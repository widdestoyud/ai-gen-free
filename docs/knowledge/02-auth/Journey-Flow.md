---
feature: auth
guardian: guardian-auth
doc_type: journey
source_commit: eae82a6
updated: 2026-10-30
tags: [guardian/auth, doc/journey]
---

# Alur Perjalanan Pengguna (Journey Flow): Autentikasi & Pengguna (Auth)

Dokumen ini mendefinisikan seluruh alur perjalanan (*journey flow*) pengguna dan administrator yang menjadi tanggung jawab `guardian-auth`, mencakup pendaftaran ber-whitelist, verifikasi email, login perangkat dikenal & baru (OTP), penolakan multi-sesi aktif (`A019`), pemulihan kata sandi, Google OAuth federasi, dan login administratif Basic Auth.

---

## Journey 1: Registrasi Pengguna Baru → Verifikasi Email

Alur ketika pengunjung mendaftarkan akun baru melalui modal registrasi dengan verifikasi domain email whitelist, validasi kata sandi kuat, pengiriman tautan aktivasi via email, dan konfirmasi tautan aktivasi pada rute `/auth/email`.

### Diagram Alur Interaksi (Journey 1)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna Publik
  participant Modal as RegisterModal (apps/web)
  participant Hook as useRegister (apps/web)
  participant BFF as Next.js API /api/register
  participant API as Fastify (/customer/register)
  participant Mailer as EmailPort (SES/Resend)
  participant Page as AuthEmailPage (/auth/email)

  User->>Modal: Masukkan Email, Password, & Setujui Syarat (18+)
  Modal->>Hook: submitRegister()
  Hook->>Hook: Validasi format & hash SHA-256 klien
  Hook->>BFF: POST /api/register { email, password }
  BFF->>API: Proxy POST /customer/register
  API->>API: isAllowedEmailDomain() & validatePassword()
  alt Domain Bukan Whitelist / Password Lemah
    API-->>BFF: 400 Bad Request (A010 / A011)
    BFF-->>Hook: Tampilkan pesan error pada formulir
  else Domain Valid (@gmail, @yahoo, @ymail)
    API->>API: Generate EmailVerificationToken (24 jam)
    API->>Mailer: sendVerificationEmail(email, token)
    API-->>BFF: 201 Created (REGISTER_SUCCESS)
    BFF-->>Modal: Tampilkan pesan konfirmasi instruksi email
  end

  User->>Page: Klik tautan email: GET /auth/email?token=xyz
  Page->>API: POST /auth/email-validation { token }
  API->>API: Verifikasi tokenHash, expiresAt > now, consumedAt = null
  API->>API: Update user.emailVerifiedAt = now() & consume token
  API-->>Page: 200 OK (EMAIL_VERIFIED)
  Page-->>User: Tampilkan status sukses verifikasi email & tombol masuk
```

### Tabel Rantai Telusur Langkah (Journey 1)

| Langkah | Aksi Pengguna / Sistem | Komponen / Handler | Bukti File:Baris |
|---|---|---|---|
| 1 | Klik "Daftar" dan lengkapi input data formulir | `RegisterModal` view Mantine | `apps/web/views/landing/components/register-modal.tsx:40-95` |
| 2 | Validasi kelayakan syarat usia 18+ dan format sandi | `useRegister.submitRegister` | `apps/web/hooks/use-register.ts:34-55` |
| 3 | Normalisasi email, cek whitelist domain (`@gmail`, `@yahoo`, `@ymail`) | `isAllowedEmailDomain` & `registerUser` | `packages/core/src/auth/email.ts:43-54` & `apps/api/src/auth/service.ts:210-220` |
| 4 | Validasi password minimal 8 karakter, 1 kapital, 1 angka | `validatePassword` | `packages/core/src/auth/password.ts:18-29` & `apps/api/src/auth/service.ts:221-229` |
| 5 | Pembuatan token verifikasi database dan pengiriman email | `registerUser` | `apps/api/src/auth/service.ts:280-308` |
| 6 | Pengguna membuka link email `/auth/email?token=...` | `AuthEmailPage` SSR | `apps/web/app/auth/email/page.tsx:12-20` |
| 7 | Validasi tokenhash, aktivasi `emailVerifiedAt`, dan hanguskan token | `validateEmailToken` | `apps/api/src/auth/service.ts:318-375` |

---

## Journey 2: Login Pelanggan pada Perangkat yang Dikenal

Alur masuk pelanggan menggunakan kredensial email dan kata sandi pada peramban/perangkat yang sebelumnya sudah pernah diverifikasi (`lastDeviceId` cocok). Sesi lama dicabut atomik dan sesi tunggal baru langsung aktif tanpa memerlukan tahapan tantangan OTP.

### Diagram Alur Interaksi (Journey 2)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna Terdaftar
  participant Modal as LoginModal (apps/web)
  participant Hook as useLogin (apps/web)
  participant API as Fastify (/customer/login)
  participant DB as PostgreSQL (User & Session)
  participant Router as Next.js App Router

  User->>Modal: Masukkan email & password
  Modal->>Hook: submitLogin()
  Hook->>Hook: hashPasswordClient(password)
  Hook->>API: POST /customer/login { email, password, deviceId }
  API->>DB: findUserOrThrow(email) & verifyPassword()
  API->>API: Cek lastDeviceId == currentDeviceId & emailVerifiedAt != null
  Note over API,DB: Perangkat dikenal -> Bypass tantangan OTP
  API->>DB: createSingleSession() (pessimistic lock & delete sesi lama)
  API-->>Hook: 200 OK { requiresOtp: false, token, user } + Set-Cookie sid
  Hook->>Hook: invalidateAuthQueries()
  Hook->>Router: router.push("/app/generate")
  Router-->>User: Alihkan langsung ke dashboard studio AI
```

### Tabel Rantai Telusur Langkah (Journey 2)

| Langkah | Aksi Pengguna / Sistem | Komponen / Handler | Bukti File:Baris |
|---|---|---|---|
| 1 | Buka modal login dan kirim formulir | `LoginModal` view | `apps/web/views/landing/components/login-modal.tsx:45-90` |
| 2 | Enkripsi pra-kirim SHA-256 pada peramban klien | `useLogin.submitLogin` | `apps/web/hooks/use-login.ts:69-82` |
| 3 | Handler HTTP memproses payload login | `handleLogin` | `apps/api/src/routes/auth.ts:193-220` |
| 4 | Verifikasi hash scrypt kata sandi pengguna | `verifyPassword` | `packages/core/src/auth/password.ts:47-67` |
| 5 | Evaluasi kesesuaian `lastDeviceId` perangkat | `loginUser` | `apps/api/src/auth/service.ts:512-528` |
| 6 | Eksekusi transaksi database sesi tunggal atomik | `createSingleSession` | `apps/api/src/auth/service.ts:72-103` |
| 7 | Injeksi cookie `sid` dan navigasi ke generator studio | `useLogin` & Next.js Router | `apps/web/hooks/use-login.ts:100-117` |

---

## Journey 3: Login Pelanggan pada Perangkat Baru → Verifikasi OTP

Alur ketika pelanggan melakukan login perdana atau masuk dari perangkat/peramban yang berbeda. Sistem mendeteksi `lastDeviceId` tidak cocok, menerbitkan kode OTP 6 digit berbatas waktu (10 menit), membuka `OtpModal`, dan menerbitkan sesi pasca kode berhasil divalidasi.

### Diagram Alur Interaksi (Journey 3)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna
  participant Modal as LoginModal (apps/web)
  participant OtpUI as OtpModal (apps/web)
  participant Hook as useLogin (apps/web)
  participant API as Fastify (/customer/login & /auth/otp-validation)
  participant Mailer as EmailPort (Transporter)
  participant DB as PostgreSQL (OtpChallenge)

  User->>Modal: Masukkan email & password di perangkat baru
  Modal->>Hook: submitLogin()
  Hook->>API: POST /customer/login { email, password, deviceId }
  API->>API: Verifikasi sandi valid & deteksi isDeviceChanged = true
  API->>DB: Simpan OtpChallenge (codeHash, attempts=0, expiresAt=10m)
  API->>Mailer: sendOtp(email, code)
  API-->>Hook: 200 OK { requiresOtp: true, deviceId, message }
  Hook->>Modal: Tutup LoginModal
  Hook->>OtpUI: Buka OtpModal & mulai countdown resend (60s)
  OtpUI-->>User: Tampilkan form input 6-digit OTP

  User->>OtpUI: Input 6 digit kode OTP dari email
  OtpUI->>Hook: submitOtp()
  Hook->>API: POST /auth/otp-validation { email, code, deviceId }
  alt Kode Salah & Percobaan < 3
    API-->>Hook: 400 Bad Request (A002: Sisa percobaan Nx)
    Hook-->>OtpUI: Tampilkan error sisa kesempatan input
  else Percobaan Salah >= 3
    API->>DB: Update consumedAt = now() (Lock challenge)
    API-->>Hook: 429 Too Many Requests (A004: Kode OTP terkunci)
    Hook-->>OtpUI: Kunci input & wajibkan minta kode baru
  else Kode Benar
    API->>DB: Hanguskan challenge & update user.lastDeviceId
    API->>DB: createSingleSession() (cabut seluruh sesi lama)
    API-->>Hook: 200 OK { token, user } + Set-Cookie sid
    Hook->>OtpUI: Tutup OtpModal
    Hook-->>User: Alihkan ke /app/generate
  end
```

### Tabel Rantai Telusur Langkah (Journey 3)

| Langkah | Aksi Pengguna / Sistem | Komponen / Handler | Bukti File:Baris |
|---|---|---|---|
| 1 | Pengguna mengirim kredensial dari peramban baru | `LoginModal` & `useLogin` | `apps/web/views/landing/components/login-modal.tsx:45-90` |
| 2 | Deteksi `isDeviceChanged` memicu pembuatan challenge OTP | `loginUser` | `apps/api/src/auth/service.ts:526-548` |
| 3 | Pengiriman email 6-digit OTP dan respon `requiresOtp: true` | `loginUser` & `handleLogin` | `apps/api/src/auth/service.ts:573-590` & `apps/api/src/routes/auth.ts:221-229` |
| 4 | Transisi modal dan aktivasi countdown kirim ulang 60 detik | `useLogin` & `OtpModal` | `apps/web/hooks/use-login.ts:93-98` & `apps/web/components/otp-modal.tsx:30-85` |
| 5 | Pengguna memasukkan 6 digit kode OTP | `OtpModal` input handler | `apps/web/components/otp-modal.tsx:88-125` |
| 6 | Pemeriksaan attempts (< 3x) dan validasi kode rahasia | `validateOtp` | `apps/api/src/auth/service.ts:787-817` |
| 7 | Update `lastDeviceId`, pembentukan sesi baru, dan pembersihan sesi lama | `validateOtp` & `createSingleSession` | `apps/api/src/auth/service.ts:830-848` |

---

## Journey 4: Login saat Sesi Sudah Aktif → Penolakan `A019` (HTTP 409)

Alur ketika permintaan login atau validasi OTP dikirim dari klien yang saat ini masih memegang token/cookie sesi yang valid di peramban. Sistem menolak permintaan dengan kode error terstandarisasi `A019` guna mencegah duplikasi sesi tak terkendali.

### Diagram Alur Interaksi (Journey 4)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna (Sesi Aktif)
  participant Client as Klien Web / Skrip
  participant API as Fastify (/customer/login)
  participant Svc as Auth Service (ensureNotLoggedIn)
  participant SessionDB as PostgreSQL (Session)

  User->>Client: Eksekusi login saat cookie "sid" masih aktif
  Client->>API: POST /customer/login (Cookie: sid=valid_token)
  API->>Svc: ensureNotLoggedIn({ currentSessionToken: sid })
  Svc->>SessionDB: userFromCookie(sid, "user")
  SessionDB-->>Svc: Sesi ditemukan & belum kedaluwarsa
  Svc-->>API: Lempar AuthError(A019, 409)
  API-->>Client: 409 Conflict: "Akun Anda saat ini sudah dalam keadaan masuk..."
  Client-->>User: Tampilkan dialog instruksi logout terlebih dahulu
```

### Tabel Rantai Telusur Langkah (Journey 4)

| Langkah | Aksi Pengguna / Sistem | Komponen / Handler | Bukti File:Baris |
|---|---|---|---|
| 1 | Request login dikirim bersama cookie `sid` atau header `x-session-token` | `handleLogin` | `apps/api/src/routes/auth.ts:204-219` |
| 2 | Pemeriksaan pra-kondisi ketiadaan sesi aktif | `ensureNotLoggedIn` | `apps/api/src/auth/service.ts:160-195` |
| 3 | Resolusi data sesi dari basis data | `userFromCookie` | `apps/api/src/auth/service.ts:186-187` |
| 4 | Pelemparan exception error `ALREADY_LOGGED_IN` | `AuthError` | `apps/api/src/auth/service.ts:188-193` |
| 5 | Format respon error standar `A019` status HTTP 409 | `AuthResponses.errors.ALREADY_LOGGED_IN` | `packages/core/src/config/responses.config.ts:111-115` |

---

## Journey 5: Lupa Kata Sandi → Reset → Konfirmasi Sandi Baru

Alur pemulihan akun pengguna ketika melupakan kata sandi: permintaan tautan reset melalui modal, evaluasi batasan laju (A021 pending 1 jam & A022 cooldown 24 jam), pengiriman email token, pembukaan rute `/auth/password`, dan konfirmasi kata sandi baru.

### Diagram Alur Interaksi (Journey 5)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna
  participant Modal as ForgotPasswordModal
  participant HookForgot as useForgotPassword
  participant API as Fastify (/auth/password-reset*)
  participant Mailer as EmailPort
  participant Page as AuthPasswordPage (/auth/password)
  participant HookReset as useResetPassword

  User->>Modal: Masukkan email untuk pemulihan akun
  Modal->>HookForgot: submitForgotPassword()
  HookForgot->>API: POST /auth/password-reset { email }
  API->>API: Cek pending token (< 1 jam -> A021) & passwordChangedAt (< 24 jam -> A022)
  alt Terkena Limit Jeda
    API-->>HookForgot: 429 Too Many Requests (A021 / A022)
    HookForgot-->>Modal: Tampilkan pesan jeda waktu
  else Permintaan Sah
    API->>Mailer: sendPasswordResetEmail(email, token)
    API-->>HookForgot: 200 OK (PASSWORD_RESET_SENT)
    HookForgot-->>Modal: Tampilkan konfirmasi pengiriman tautan
  end

  User->>Page: Klik link email: GET /auth/password?token=abc
  Page->>HookReset: useResetPassword(token)
  HookReset->>API: POST /auth/password-reset-validation { token }
  API-->>HookReset: 200 OK (PASSWORD_RESET_VALID)
  HookReset-->>Page: Formulir input kata sandi baru terbuka

  User->>Page: Input kata sandi baru (min 8 char, 1 kapital, 1 digit)
  Page->>HookReset: confirmReset()
  HookReset->>API: POST /auth/password-reset-confirm { token, password }
  API->>API: Hash sandi scrypt, hanguskan token, cabut SEMUA sesi aktif
  API-->>HookReset: 200 OK (PASSWORD_RESET_SUCCESS)
  HookReset-->>User: Tampilkan notifikasi sukses & arahkan ke login
```

### Tabel Rantai Telusur Langkah (Journey 5)

| Langkah | Aksi Pengguna / Sistem | Komponen / Handler | Bukti File:Baris |
|---|---|---|---|
| 1 | Input email pada dialog lupa kata sandi | `ForgotPasswordModal` | `apps/web/views/landing/components/forgot-password-modal.tsx:40-80` |
| 2 | Pengiriman request pemulihan sandi | `useForgotPassword` | `apps/web/hooks/use-forgot-password.ts:35-50` |
| 3 | Evaluasi aturan gate pending token (1 jam) dan cooldown (24 jam) | `evaluatePasswordResetRequest` | `apps/api/src/auth/service.ts:1655-1673` |
| 4 | Pembuatan token reset di DB dan pengiriman email | `requestPasswordReset` | `apps/api/src/auth/service.ts:1675-1711` |
| 5 | Akses halaman `/auth/password?token=...` | `AuthPasswordPage` SSR | `apps/web/app/auth/password/page.tsx:12-20` |
| 6 | Validasi awal integritas token reset tanpa mengonsumsi token | `validatePasswordResetToken` | `apps/api/src/auth/service.ts:1717-1721` |
| 7 | Konfirmasi sandi baru, konsumsi token, dan pencabutan seluruh sesi | `confirmPasswordReset` | `apps/api/src/auth/service.ts:1726-1770` |

---

## Journey 6: Masuk / Daftar Menggunakan Google OAuth 2.0

Alur autentikasi federasi Google: pengguna memilih "Lanjut dengan Google", NextAuth menangani alur OAuth PKCE, menukar kode otoritas menjadi `idToken`, dan melakukan pertukaran kredensial server-to-server ke Fastify `/auth/google` tanpa memerlukan OTP email.

### Diagram Alur Interaksi (Journey 6)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna
  participant Btn as GoogleAuthButton (apps/web)
  participant NextAuth as NextAuth Adapter (apps/web)
  participant Google as Google IdP (OAuth 2.0)
  participant API as Fastify (/auth/google)
  participant DB as PostgreSQL (User & Session)

  User->>Btn: Klik tombol "Masuk dengan Google"
  Btn->>NextAuth: signIn("google")
  NextAuth->>Google: Redirect OAuth 2.0 (state, PKCE, nonce)
  Google->>User: Dialog persetujuan akun Google
  User->>Google: Izinkan otorisasi
  Google-->>NextAuth: Callback redirect dengan authorization code
  NextAuth->>Google: Tukar authorization code -> id_token
  NextAuth->>API: Server-to-server POST /auth/google { idToken } + x-internal-secret
  API->>Google: Verifikasi signature JWKS token, aud, iss, dan email_verified
  API->>DB: Cari user berdasarkan googleSub atau email
  alt Akun Sudah Ada via Password (Verified)
    API-->>NextAuth: 409 Conflict (A034: AUTH_METHOD_MISMATCH)
    NextAuth-->>User: Redirect ke beranda dengan pesan error metode masuk
  else Akun Baru / Akun Terverifikasi Google
    API->>DB: Upsert User (authProvider: google, googleSub)
    API->>DB: createSingleSession() (cabut seluruh sesi lama)
    API-->>NextAuth: 200 OK { token, sid, user }
    NextAuth->>NextAuth: Bungkus sid ke dalam JWT session cookie
    NextAuth-->>User: Alihkan ke /app/generate
  end
```

### Tabel Rantai Telusur Langkah (Journey 6)

| Langkah | Aksi Pengguna / Sistem | Komponen / Handler | Bukti File:Baris |
|---|---|---|---|
| 1 | Klik tombol Google pada modal masuk atau registrasi | `GoogleAuthButton` | `apps/web/components/google-auth-button.tsx:25-60` |
| 2 | Inisiasi OAuth client provider NextAuth | `createAuth` Google provider | `apps/web/lib/create-auth.ts:187-195` |
| 3 | Pertukaran server-to-server `idToken` ke Fastify | `createAuth.callbacks.signIn` | `apps/web/lib/create-auth.ts:197-235` |
| 4 | Verifikasi signature token Google OAuth & klaim `email_verified` | `loginWithGoogle` | `apps/api/src/auth/service.ts:911-931` |
| 5 | Penanganan konflik metode akun password terdaftar (`A034`) | `loginWithGoogle` | `apps/api/src/auth/service.ts:974-981` |
| 6 | Pembuatan akun baru / update identitas `googleSub` | `loginWithGoogle` | `apps/api/src/auth/service.ts:951-1010` |
| 7 | Penerbitan sesi tunggal tanpa tantangan OTP tambahan | `createSingleSession` | `apps/api/src/auth/service.ts:1014-1035` |

---

## Journey 7: Autentikasi Administrator (Basic Auth di Edge & Login Mandiri Tanpa OTP)

Alur autentikasi internal administrator sistem: perimeter edge Next.js Middleware menuntut header HTTP Basic Auth, diikuti pengisian formulir kredensial administrator di `/admin`, dan penerbitan cookie `sid_admin` tanpa ketergantungan OTP.

### Diagram Alur Interaksi (Journey 7)

```mermaid
sequenceDiagram
  autonumber
  actor Admin as Administrator
  participant Edge as Next.js Middleware (edge)
  participant Page as AdminHomePage (/admin)
  participant Form as AdminLoginForm (apps/web)
  participant Hook as useAdminLogin (apps/web)
  participant API as Fastify (/admin/login)
  participant DB as PostgreSQL (User & Session)

  Admin->>Edge: Akses rute GET /admin
  Edge->>Edge: Cek header Authorization: Basic base64(user:pass)
  alt Basic Auth Kosong atau Tidak Cocok
    Edge-->>Admin: 401 Unauthorized (WWW-Authenticate: Basic realm="admin")
  else Basic Auth Cocok (safeCompare)
    Edge->>Page: Lanjutkan request ke Server Component /admin
    Page->>Page: loadAdminMe() via fetchAdminApi
    alt Belum Memiliki Sesi Admin
      Page->>Form: Render AdminLoginForm
      Form-->>Admin: Tampilkan formulir input username & kata sandi admin
    else Sesi Admin Valid
      Page-->>Admin: Tampilkan Admin Dashboard penuh
    end
  end

  Admin->>Form: Masukkan username & kata sandi
  Form->>Hook: submitLogin()
  Hook->>API: POST /admin/login { username, password }
  API->>DB: Cari user where role="admin" & verifyPassword()
  API->>DB: createSingleSession(kind: "admin") (cabut sesi admin lama)
  API-->>Hook: 200 OK { token, user } + Set-Cookie sid_admin
  Hook-->>Admin: Redirect dan segarkan rute /admin
```

### Tabel Rantai Telusur Langkah (Journey 7)

| Langkah | Aksi Pengguna / Sistem | Komponen / Handler | Bukti File:Baris |
|---|---|---|---|
| 1 | Akses rute `/admin` diperiksa di level middleware edge | `middleware` | `apps/web/middleware.ts:24-36` |
| 2 | Validasi kredensial Basic Auth konstan-waktu (`safeCompare`) | `safeCompare` & `middleware` | `apps/web/middleware.ts:9-19` & `apps/web/middleware.ts:48-55` |
| 3 | Evaluasi status sesi administrator aktif | `loadAdminMe` di `AdminHomePage` | `apps/web/app/admin/page.tsx:136-155` |
| 4 | Tampilan formulir login admin jika sesi belum terbentuk | `AdminLoginForm` | `apps/web/views/admin/components/admin-login-form.tsx:1-42` |
| 5 | Submit kredensial admin tanpa intervensi OTP | `useAdminLogin` | `apps/web/hooks/use-admin-login.ts:17-41` |
| 6 | Pemeriksaan kredensial dan hak akses role "admin" | `loginAdmin` | `apps/api/src/auth/service.ts:1409-1454` |
| 7 | Penerbitan cookie `sid_admin` dan sesi tunggal admin | `createSingleSession` & `handleAdminLogin` | `apps/api/src/auth/service.ts:1469-1480` & `apps/api/src/routes/admin.ts:151-157` |

---

## Journey 8: Pengaduan & Layanan Bantuan Pelanggan Terautentikasi (`/app/support` → `POST /customer/support` → `EmailPort` & Audit Log)

Alur ketika pelanggan terautentikasi membuka halaman bantuan dari menu akun sidebar (`AppWorkspace`), memilih kategori keluhan (`invoice`, `billing`, `generate`, `account`, `other`), mengisi pesan keluhan berpanduan placeholder dinamis, mengirim tiket via JSON body, menerima respons sukses HTTP 200 dengan `transaction_id`, dan sistem mengirim email resmi ke `support@satulabs.id` dengan identitas sesi server anti-IDOR serta mencatat aktivitas `SUPPORT_REQUEST_SENT`.

### Diagram Alur Interaksi (Journey 8)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pelanggan Terautentikasi
  participant Sidebar as AppWorkspace (Sidebar Menu)
  participant Page as SupportPage (/app/support)
  participant View as SupportPageView (apps/web)
  participant Hook as useSupport (apps/web)
  participant BFF as Next.js BFF (/api/support)
  participant API as Fastify (/customer/support)
  participant Redis as Redis Rate Limiter
  participant Mailer as EmailPort (SmtpMailer)
  participant DB as PostgreSQL (UserActivityLog)

  User->>Sidebar: Klik menu "Bantuan & Pengaduan" di bawah menu Bahasa
  Sidebar->>Page: Navigasi router.push("/app/support")
  Page->>View: Render SupportPageView
  View->>Hook: Inisialisasi useSupport()
  User->>View: Pilih kategori (misal: invoice) & ketik pesan (10-2000 karakter)
  View->>Hook: setCategory("invoice") & setMessage(...)
  Note over View: Placeholder dinamis memandu mencantumkan INV-XXXXXXXX atau Job ID
  User->>View: Klik tombol "Kirim Pesan Bantuan"
  View->>Hook: handleSubmit(e)
  Hook->>BFF: POST /api/support { category: "invoice", message: "..." }
  BFF->>API: Proxy POST /customer/support (Cookie: sid, Forward Headers)
  API->>API: userFromCookie(sid, "user") (anti-IDOR & session guard)
  alt Sesi tidak valid / Akun terblokir
    API-->>BFF: 401 Unauthorized (A006)
    BFF-->>Hook: Error sesi -> Redirect ke /
  else Sesi Valid
    API->>API: Validasi input: category enum & message.trim() (10..2000)
    alt Payload tidak valid / kirim via query string
      API-->>BFF: 400 Bad Request (E002) (Kuota rate limit TIDAK terpotong)
      BFF-->>Hook: Tampilkan error validasi pada form
    else Payload Valid
      API->>Redis: enforceRateLimit("ratelimit:support:user:" + userId, maxAttempts: 5, window: 1800s)
      alt Percobaan ke-6 dalam 30 menit
        Redis-->>API: { allowed: false }
        API-->>BFF: 429 Too Many Requests (A008)
        BFF-->>Hook: Tampilkan peringatan batas pengiriman 5x / 30m
      else Diizinkan (1..5)
        Redis-->>API: { allowed: true }
        API->>Mailer: sendSupportEmail({ userId, userEmail, category, message })
        Mailer->>Mailer: Escape HTML, format From: "<email> via SatuLabs" & Reply-To: <email>, sign DKIM
        API->>DB: void recordUserActivity("SUPPORT_REQUEST_SENT") (non-blocking)
        API-->>BFF: 200 OK { message, transaction_id }
        BFF-->>Hook: Sukses pengiriman tiket bantuan
        Hook-->>View: Reset form & tampilkan konfirmasi sukses beserta transaction_id
        View-->>User: Tampilkan notifikasi laporan diterima & balasan ke email akun
      end
    end
  end
```

### Tabel Rantai Telusur Langkah (Journey 8)

| Langkah | Aksi Pengguna / Sistem | Komponen / Handler | Bukti File:Baris |
|---|---|---|---|
| 1 | Buka menu akun sidebar dan pilih "Bantuan & Pengaduan" | `AppWorkspace` dropdown menu | `apps/web/components/app-workspace.tsx:283-294` |
| 2 | Proteksi SSR halaman terautentikasi (redirect `/` jika tanpa sesi) | `AppSectionLayout` | `apps/web/app/app/layout.tsx:8-14` & `apps/web/app/app/support/page.tsx:1-12` |
| 3 | Render formulir bantuan dengan 5 kategori topik dan placeholder dinamis | `SupportPageView` | `apps/web/views/app/support/support-view.tsx:1-178` |
| 4 | Pengelolaan state, kalkulasi karakter, dan submit hook controller | `useSupport` | `apps/web/hooks/use-support.ts:1-135` |
| 5 | Penerusan request via BFF route handler terdaftar | `POST /api/support` | `apps/web/app/api/support/route.ts:1-10` & `apps/web/lib/api-mapping.ts:365-376` |
| 6 | Pemeriksaan sesi terautentikasi anti-IDOR dan validasi payload body | `handleCustomerSupport` | `apps/api/src/routes/auth.ts:642-706` |
| 7 | Pemeriksaan kuota rate limit 5x / 30m di Redis | `submitSupportRequest` | `packages/core/src/config/rate-limit.config.ts:112-130` & `apps/api/src/auth/service.ts:1952-1960` |
| 8 | Pengiriman email bantuan resmi via transport SMTP DKIM | `sendSupportEmail` (`EmailPort`) | `apps/api/src/mail/smtp.ts:249-318` |
| 9 | Pencatatan audit telemetri non-blocking ke database | `recordUserActivity` | `apps/api/src/auth/service.ts:1984-1992` & `apps/api/src/activity/service.ts:16-49` |
| 10 | Inspeksi aktivitas admin di panel detail pengguna | `UserActivityTable` | `apps/web/views/admin/users/components/user-activity-table.tsx:30-34` & `apps/web/lib/admin.ts:95-96` |
