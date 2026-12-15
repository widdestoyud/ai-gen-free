---
feature: auth
guardian: guardian-auth
doc_type: modules
source_commit: 5c6e501
updated: 2026-11-01
tags: [guardian/auth, doc/modules]
---

# Modul & Endpoint: Autentikasi & Pengguna (Auth)

Dokumen ini memetakan seluruh modul, halaman antarmuka, komponen modal, hook controller, rute API Fastify/NextAuth, fungsi backend internal, dan entitas Prisma yang dimiliki maupun dikonsumsi oleh domain Autentikasi & Pengguna (`guardian-auth`).

---

## Halaman

Daftar rute halaman Next.js yang menjadi kepemilikan guardian-auth:

| Route | Entry File | View Komponen | Owner | Konsumen | Deskripsi |
|---|---|---|---|---|---|
| `/auth/email` | `apps/web/app/auth/email/page.tsx:1-20` | `EmailValidationView` (`apps/web/views/auth/components/email-validation-view.tsx:1-22`) | auth | - | Halaman konfirmasi aktivasi email pengguna via tautan bertanda tangan |
| `/auth/password` | `apps/web/app/auth/password/page.tsx:1-20` | `ResetPasswordView` (`apps/web/views/auth/components/reset-password-view.tsx:1-76`) | auth | - | Halaman penetapan kata sandi baru pasca verifikasi token lupa kata sandi |
| `/app/profile` | `apps/web/app/app/profile/page.tsx:1-12` | `ProfilePageView` (`apps/web/views/app/profile/profile-view.tsx:1-10`) | auth | - | Halaman manajemen profil mandiri, data identitas, preferensi mode, dan ubah sandi |
| `/app/support` | `apps/web/app/app/support/page.tsx:1-12` | `SupportPageView` (`apps/web/views/app/support/support-view.tsx:1-178`) | auth | home, order, billing, generate | Halaman pengaduan dan bantuan resmi pelanggan terautentikasi (5 kategori topik, placeholder dinamis, sanitasi anti-IDOR) |
| `/admin/login` | `apps/web/app/admin/login/page.tsx:1-5` | Redirect ke `/admin` (`apps/web/views/admin/components/admin-login-form.tsx:1-42`) | auth | - | Rute pengalihan login internal admin ke panel `/admin` |
| `/admin/users` | `apps/web/app/admin/users/page.tsx:1-84` | `AdminUsersPageView` (`apps/web/views/admin/users/admin-users-view.tsx:1-35`) | auth | - | Direktori manajemen seluruh akun pengguna terdaftar dengan fitur pencarian dan paginasi |
| `/admin/users/[id]` | `apps/web/app/admin/users/[id]/page.tsx:1-40` | `AdminUserDetail` (`apps/web/views/admin/users/components/user-detail.tsx:1-161`) | auth | billing, home | Halaman rincian profil pengguna spesifik, saldo kredit, status, dan riwayat aktivitas |
| `/admin/settings` (section) | `apps/web/app/admin/settings/page.tsx:1-25` | `AdminTesterAccountForm` (`apps/web/views/admin/settings/components/tester-account-form.tsx:1-80`) | order | auth, generate | Section konfigurasi akun reviewer / tester payment gateway |

Komponen antarmuka publik pendukung:
- `LoginModal`: Modal login kredensial dan federasi Google (`apps/web/views/landing/components/login-modal.tsx:1-173`).
- `RegisterModal`: Modal pendaftaran akun dengan persetujuan syarat 18+ (`apps/web/views/landing/components/register-modal.tsx:1-199`).
- `ForgotPasswordModal`: Modal permintaan tautan pemulihan kata sandi (`apps/web/views/landing/components/forgot-password-modal.tsx:1-166`).
- `OtpModal`: Dialog modal challenge verifikasi kode OTP 6-digit perangkat baru (`apps/web/components/otp-modal.tsx:1-155`).
- `GoogleAuthButton`: Tombol interaksi masuk federasi Google OAuth 2.0 (`apps/web/components/google-auth-button.tsx:1-92`).
- `AccountSettings`: Panel formulir pembaruan profil pengguna anti-IDOR (`apps/web/views/app/profile/components/account-settings.tsx:1-100`).
- `SupportPageView`: Tampilan formulir pengaduan satu arah pelanggan terintegrasi email support (`apps/web/views/app/support/support-view.tsx:1-178`).

---

## Hook & Controller

Controller logika di sisi klien sesuai ketentuan arsitektur ADR 0013:

- `useSupport` (`apps/web/hooks/use-support.ts:1-135`):
  - Mengelola state form bantuan (`category`, `message`, `submitting`, `error`, `success`, `transactionId`).
  - Menghitung panjang karakter aktif dan memvalidasi batasan 10 hingga 2.000 karakter setelah di-*trim*.
  - Mengirim payload JSON body `{ category, message }` ke `/api/support` dan menangani mapping error terstandarisasi.
- `useLogin` (`apps/web/hooks/use-login.ts:14-118`):
  - Mengelola state form login, hashing SHA-256 klien, dan pembukaan `OtpModal`.
  - Mengelola cooldown timer 60 detik kirim ulang OTP.
  - Mengatur invalidasi query cache profil pengguna pasca-login berhasil.
- `useRegister` (`apps/web/hooks/use-register.ts:8-60`):
  - Memvalidasi syarat usia 18+ dan ketentuan layanan.
  - Melakukan validasi awal format password sebelum kirim payload.
  - Mengenkripsi password dengan SHA-256 klien ke `/api/register`.
- `useForgotPassword` (`apps/web/hooks/use-forgot-password.ts:6-50`):
  - Menangani pengiriman permohonan tautan reset sandi ke `/api/reset-password`.
- `useResetPassword` (`apps/web/hooks/use-reset-password.ts:8-96`):
  - Memvalidasi status keaktifan token reset pada peramban klien via `/api/reset-password-validation`.
  - Mengirim konfirmasi kata sandi baru ke `/api/reset-password-confirm`.
- `useAdminLogin` (`apps/web/hooks/use-admin-login.ts:8-53`):
  - Menangani otentikasi admin via `/api/admin/login` tanpa tahapan OTP.

---

## Endpoint (owner)

Endpoint API yang dimiliki secara penuh oleh domain Autentikasi & Pengguna:

### 1. API Core Backend (`apps/api`)

| Method | FE Path | BE Path | Handler Backend | Bukti File:Baris |
|---|---|---|---|---|
| `POST` | `/api/user/register` / `/api/customer/register` | `/customer/register` | `handleRegister` | `apps/api/src/routes/auth.ts:59-94` |
| `POST` | Server-to-server (NextAuth) | `/auth/google` | Google OAuth handler | `apps/api/src/routes/auth.ts:100-157` |
| `POST` | `/api/auth/email-validation` | `/auth/email-validation` | `handleEmailValidation` | `apps/api/src/routes/auth.ts:163-187` |
| `POST` | `/api/user/login` / `/api/customer/login` | `/customer/login` | `handleLogin` | `apps/api/src/routes/auth.ts:193-261` |
| `POST` | `/api/auth/otp` / `/api/auth/otp/request` | `/auth/otp` | `handleResendOtp` | `apps/api/src/routes/auth.ts:268-299` |
| `POST` | `/api/auth/otp/verify` / `/api/auth/otp-validation` | `/auth/otp-validation` | `handleOtpValidation` | `apps/api/src/routes/auth.ts:306-351` |
| `GET` | `/api/user/profile` / `/api/customer/profile` | `/customer/profile` | `handleGetProfile` | `apps/api/src/routes/auth.ts:358-372` |
| `PATCH` | `/api/user/profile` / `/api/customer/profile` | `/customer/profile` | `handlePatchProfile` | `apps/api/src/routes/auth.ts:373-407` |
| `PUT` | `/api/user/profile` / `/api/customer/profile` | `/customer/profile` | `handlePatchProfile` | `apps/api/src/routes/auth.ts:431` |
| `GET` | `/api/me` | `/customer/profile` (rewrite) | `handleGetProfile` | `apps/api/src/http-rewrite.ts:30` & `apps/api/src/routes/auth.ts:429` |
| `POST` | `/api/user/logout` / `/api/auth/logout` | `/customer/logout` | `handleLogout` | `apps/api/src/routes/auth.ts:436-479` |
| `POST` | `/api/customer/password-change` / `/api/user/password-change` | `/customer/password-change` | `handleChangePassword` | `apps/api/src/routes/auth.ts:485-535` |
| `POST` | `/api/auth/password-reset` | `/auth/password-reset` | `handlePasswordReset` | `apps/api/src/routes/auth.ts:542-575` |
| `POST` | `/api/auth/password-reset-validation` | `/auth/password-reset-validation` | `handlePasswordResetValidation` | `apps/api/src/routes/auth.ts:577-601` |
| `POST` | `/api/auth/password-reset-confirm` | `/auth/password-reset-confirm` | `handlePasswordResetConfirm` | `apps/api/src/routes/auth.ts:603-635` |
| `POST` | `/api/support` / `/api/customer/support` | `/customer/support` | `handleCustomerSupport` | `apps/api/src/routes/auth.ts:642-706` |
| `POST` | `/api/admin/login` | `/admin/login` | `handleAdminLogin` | `apps/api/src/routes/admin.ts:115-163` |
| `POST` | `/api/admin/auth/logout` | `/admin/logout` | `handleAdminLogout` | `apps/api/src/routes/admin.ts:168-185` |
| `GET` | `/api/admin/me` | `/admin/me` | `handleAdminMe` | `apps/api/src/routes/admin.ts:82` |
| `GET` | `/api/admin/users` / `/api/admin/customer/list` | `/admin/users` | `handleListUsers` | `apps/api/src/routes/admin.ts:201-258` |
| `GET` | `/api/admin/users/:id` | `/admin/users/:id` | `handleGetUser` | `apps/api/src/routes/admin.ts:361-370` |
| `GET` | `/api/admin/settings/tester-account` | `/admin/settings/tester-account` | `handleGetTesterAccount` | `apps/api/src/routes/admin.ts:330-336` |
| `PUT` | `/api/admin/settings/tester-account` | `/admin/settings/tester-account` | `handlePutTesterAccount` | `apps/api/src/routes/admin.ts:338-359` |
| `PATCH` | `/api/admin/settings/tester-account` | `/admin/settings/tester-account` | `handlePutTesterAccount` | `apps/api/src/routes/admin.ts:359` |

### 2. Next.js Route Handlers & NextAuth Adapter (`apps/web`)

| Method | Endpoint | Deskripsi | Bukti File:Baris |
|---|---|---|---|
| `GET`/`POST` | `/api/session/[...nextauth]` | Rute NextAuth v5 session handler klien dan provider credentials | `apps/web/app/api/session/[...nextauth]/route.ts:1-4` |
| `POST` | `/api/register` | BFF proxy route handler registrasi | `apps/web/app/api/[...path]/route.ts:10-50` |
| `POST` | `/api/login` | BFF proxy route handler login pelanggan | `apps/web/app/api/[...path]/route.ts:10-50` |
| `POST` | `/api/otp-validation` | BFF proxy route handler validasi OTP | `apps/web/app/api/[...path]/route.ts:10-50` |
| `POST` | `/api/reset-password` | BFF proxy route handler permintaan token reset sandi | `apps/web/app/api/[...path]/route.ts:10-50` |
| `POST` | `/api/reset-password-confirm` | BFF proxy route handler konfirmasi sandi baru | `apps/web/app/api/[...path]/route.ts:10-50` |
| `POST` | `/api/support` | BFF proxy route handler pengiriman pengaduan pelanggan | `apps/web/app/api/support/route.ts:1-10` |
| `POST` | `/api/customer/support` | Alias kanonik BFF proxy route handler pengaduan pelanggan | `apps/web/lib/api-mapping.ts:371-376` |

---

## Endpoint yang Dikonsumsi (owner lain)

Endpoint milik guardian fitur lain yang dipanggil oleh halaman/komponen Auth:

| Method | FE Path | BE Path | Owner Asli | Dipanggil Dari | Alasan Konsumsi |
|---|---|---|---|---|---|
| `GET` | `/api/admin/users/:id/activities` | `/admin/users/:id/activities` | home | `apps/web/views/admin/users/components/user-activity-table.tsx:74` | Menampilkan tabel log aktivitas pengguna di rute `/admin/users/[id]` |
| `POST` | `/api/admin/users/:id/wallet/adjust` | `/admin/topup/poin/:id` | billing | `apps/web/views/admin/users/components/user-detail.tsx:59` | Penyesuaian manual saldo koin pengguna oleh admin di `/admin/users/[id]` |
| `POST` | `/api/admin/users/:id/cooldown/reset` | `/admin/users/:id/cooldown/reset` | generate | `apps/web/views/admin/users/components/user-detail.tsx:90` | Reset cooldown waktu generate pengguna oleh admin di `/admin/users/[id]` |

---

## BE-only

Fungsi internal backend, service domain, dan rute backend tanpa ekspos langsung ke frontend publik:

- `/admin/customer/list` (`apps/api/src/routes/admin.ts:256`): Rute alias backend Fastify `GET /admin/customer/list` untuk `GET /admin/users` (`handleListUsers`) dalam direktori manajemen akun pengguna.
- `/admin/register` (`apps/api/src/routes/admin.ts:109`): Rute registrasi backend admin awal `POST /admin/register` internal tanpa tantangan OTP (`handleAdminRegister`).
- `/customer/change-password` (`apps/api/src/routes/auth.ts:534`): Rute alias backend Fastify `POST /customer/change-password` untuk `POST /customer/password-change` (`handleChangePassword`).
- `createSingleSession` (`apps/api/src/auth/service.ts:72-103`): Transaksi atomik pembersihan sesi lama dan pembuatan sesi tunggal baru dengan row-lock `FOR UPDATE`.
- `ensureNotLoggedIn` (`apps/api/src/auth/service.ts:160-195`): Pengecekan pra-kondisi untuk menolak login ganda dengan melempar exception `A019` (HTTP 409).
- `findUserOrThrow` (`apps/api/src/auth/service.ts:142-152`): Helper verifikasi keberadaan pengguna yang melempar error `A018` (HTTP 404).
- `hashPassword` & `verifyPassword` (`packages/core/src/auth/password.ts:36-67`): Fungsi hashing scrypt 16-byte salt dan verifikasi tahan timing attack.
- `validatePassword` (`packages/core/src/auth/password.ts:18-29`): Aturan kompleksitas kata sandi minimal 8 karakter, 1 huruf kapital, 1 angka.
- `isAllowedEmailDomain` (`packages/core/src/auth/email.ts:43-54`): Whitelist domain email resmi konsumen (@gmail.com, @yahoo.com, @ymail.com).
- `evaluatePasswordResetRequest` (`packages/core/src/auth/password-reset.ts:24-58`): Pengecekan aturan jeda token pending 1 jam dan cooldown 24 jam pasca ganti sandi.
- `verifySessionBinding` (`packages/core/src/auth/session-security.ts:50-90`): Deteksi session hijacking via perbandingan User-Agent dan subnet IP klien.
- `getTesterAccountSetting` & `putTesterAccountSetting` (`apps/api/src/admin/service.ts:147-210`): Tata kelola pengaturan akun penguji payment gateway.
- `createSmtpMailer` (`apps/api/src/mail/smtp.ts:164-361`): Transporter email transaksional (`EmailPort`) untuk pengiriman OTP, verifikasi akun, reset sandi, dan bantuan pelanggan dengan Hostinger SMTP Port 465 SSL/TLS, penandatanganan DKIM, dan header RFC 5322.
- `resolveDkimConfig` (`apps/api/src/mail/smtp.ts:145-158`): Helper resolusi konfigurasi DKIM (domain, selector, RSA private key) dari environment dengan penanganan newline multiline string.
- `generateAuthMessageId` (`apps/api/src/mail/smtp.ts:160-162`): Pembangkit format Message-ID kanonik RFC 5322 bertanda tangan tag auth (`<auth-${tag}-${timestamp}-${uuid}@satulabs.id>`).
- `smtpSecure` (`apps/api/src/mail/smtp.ts:34-39`): Helper resolusi TLS deterministik yang mengevaluasi `true` saat port bernilai 465 atau `SMTP_SECURE=true`.
- `formatSupportSenderDisplayName` (`apps/api/src/mail/smtp.ts:57-77`): Helper sanitasi Display Name pengirim bantuan pelanggan untuk mengeliminasi penalti spam `FROM_NAME_HAS_EMAIL` (membuang `@`, tanda kutip, CRLF, dan angle brackets; fallback ke username prefix sebelum `@` atau label ramah `"Pelanggan SatuLabs"`).
- `submitSupportRequest` (`apps/api/src/auth/service.ts:1932-1996`): Use case pengiriman formulir bantuan pelanggan dengan anti-IDOR (identitas diambil dari sesi server), penegakan rate limit 5x / 30m (`RateLimitConfig.supportRequest`), sanitasi HTML/header, transport email `EmailPort.sendSupportEmail`, dan pencatatan riwayat aktivitas `SUPPORT_REQUEST_SENT` secara *non-blocking*.
- `sendSupportEmail` (`apps/api/src/mail/smtp.ts:290-355`): Implementasi `EmailPort` untuk pengiriman email bantuan ke `process.env.SUPPORT_EMAIL` (`support@satulabs.id`) dengan envelope domain resmi SatuLabs (`From: "${senderDisplayName}" <${envelopeAddress}>` via helper sanitasi `formatSupportSenderDisplayName` bebas karakter `@`), `Reply-To: <cleanUserEmail>`, Message-ID RFC 5322 (`<auth-support-${timestamp}-${uuid}@satulabs.id>`), dan DKIM signing.

---

## Modul Backend/Worker/Package

1. **`apps/api/src/auth`**: Modul inti backend Fastify yang mengelola seluruh alur registrasi, login kredensial, verifikasi email, OTP challenge, dan manajemen sesi tunggal.
2. **`packages/core/src/auth`**: Package inti penyedia logika kriptografi (`password.ts`), validasi domain email (`email.ts`), gerbang pemulihan sandi (`password-reset.ts`), dan session security (`session-security.ts`).
3. **`packages/core/src/config`**: Konfigurasi terpusat batasan laju `RateLimitConfig` (`rate-limit.config.ts`) dan respon error/sukses `AuthResponses` (`responses.config.ts`).
4. **`apps/web/lib/create-auth.ts`**: Pabrik konfigurasi NextAuth v5 untuk manajemen cookie JWT dan callback Google OAuth federasi.
5. **`apps/web/middleware.ts`** (`apps/web/middleware.ts:24-56`): Edge middleware proteksi perimeter HTTP Basic Auth ketat untuk akses panel dan API admin (termasuk `/admin/showcase` dan `/admin/legal`).
6. **`apps/api/src/mail/smtp.ts`** (`apps/api/src/mail/smtp.ts:1-361`): Adapter implementasi `EmailPort` nodemailer dengan konfigurasi Hostinger SMTP port 465 SSL/TLS, DKIM signing terintegrasi, sanitasi layout preheader email tanpa manipulasi font mini (`font-size: 1px`, `line-height: 1px`) maupun warna teks kontras rendah (`color: #0d0f14`), penegakan header RFC 5322, sanitasi Display Name bantuan (`FROM_NAME_HAS_EMAIL` fix), dan pengiriman email bantuan pelanggan `sendSupportEmail`.

---

## Data (Prisma model)

Model database pada `prisma/schema.prisma` yang dikelola atau dibaca secara penuh oleh domain Autentikasi & Pengguna:

- `User` (`prisma/schema.prisma:75-115`):
  - Entitas akun pengguna (id, email, passwordHash, authProvider, googleSub, displayName, avatarUrl, phoneNumber, ktp, address, gender, lastDeviceId, lastLoginAt, passwordChangedAt, role, bannedAt).
  - Dikelola oleh `apps/api/src/auth/service.ts:267-277` dan `apps/api/src/auth/service.ts:954-1010`.
- `Session` (`prisma/schema.prisma:152-164`):
  - Model sesi aktif tunggal pengguna dan admin (id, userId, kind, tokenHash, expiresAt, ip, userAgent).
  - Dikelola oleh `apps/api/src/auth/service.ts:85-103`.
- `EmailVerificationToken` (`prisma/schema.prisma:117-127`):
  - Token verifikasi aktivasi email (id, userId, tokenHash, expiresAt, consumedAt).
  - Dikelola oleh `apps/api/src/auth/service.ts:283-295` dan `apps/api/src/auth/service.ts:346-350`.
- `OtpChallenge` (`prisma/schema.prisma:166-177`):
  - Tantangan kode OTP perangkat baru (id, email, codeHash, expiresAt, attempts, consumedAt, ip).
  - Dikelola oleh `apps/api/src/auth/service.ts:558-571` dan `apps/api/src/auth/service.ts:788-827`.
- `PasswordResetToken` (`prisma/schema.prisma:129-140`):
  - Token pemulihan kata sandi (id, userId, tokenHash, expiresAt, consumedAt, ip).
  - Dikelola oleh `apps/api/src/auth/service.ts:1677-1690` dan `apps/api/src/auth/service.ts:1748-1762`.
