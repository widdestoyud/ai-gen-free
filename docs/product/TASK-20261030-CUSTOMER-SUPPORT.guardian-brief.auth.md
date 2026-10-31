---
doc_type: guardian-brief
template_name: guardian-brief
unit_id: TASK-20261030-CUSTOMER-SUPPORT
feature: auth
guardian: guardian-auth
status: Pre-Flight Brief
source_commit: eae82a680dc2fcff1df76836e1b11269878a8766
updated: 2026-10-30
---

# Guardian Brief: TASK-20261030-CUSTOMER-SUPPORT — Fitur Autentikasi & Pengguna (Auth)

Tanggal: 2026-10-30 · Guardian: `guardian-auth` · Status: Pre-Flight Brief

## Unit
- **Unit ID**: `TASK-20261030-CUSTOMER-SUPPORT`
- **Judul Permohonan**: Halaman & Endpoint Bantuan Pelanggan (`/app/support` & `POST /customer/support`)
- **Tipe Perubahan**: `fitur_baru`
- **Deskripsi Ringkas**: Menambahkan halaman bantuan pelanggan terautentikasi di `/app/support` (diakses dari menu akun bawah sidebar `AppWorkspace` tepat di bawah opsi Bahasa) serta endpoint `POST /api/support` -> `POST /customer/support` untuk mengirimkan keluhan pelanggan (5 kategori: `invoice`, `billing`, `generate`, `account`, `other`; pesan 10–2.000 karakter) ke `support@satulabs.id` melalui `EmailPort` (`apps/api/src/mail/smtp.ts`) dengan identitas pengirim yang diambil mutlak dari sesi server (`session.user`), pencatatan aktivitas `SUPPORT_REQUEST_SENT` di `UserActivityLog`, dan pembatasan laju 5x per 30 menit per user di `RateLimitConfig`.

## Journey Terdampak
- **Journey Utama**:
  - **Proteksi Sesi & Anti-IDOR Pelanggan Terautentikasi** (sejalan dengan pola `GET/PATCH /customer/profile` pada `apps/api/src/routes/auth.ts:358-407` dan layout sesi `/app/*` pada `apps/web/app/app/layout.tsx:8-14`).
  - **Transmisi Email Transaksional (`EmailPort`) & Deliverabilitas RFC 5322 / DKIM** (`packages/core/src/ports/email.ts:1-5` & `apps/api/src/mail/smtp.ts:78-220`).
  - **Konfigurasi Terpusat Rate Limit & Respon** (`packages/core/src/config/rate-limit.config.ts:18-111` & `packages/core/src/config/responses.config.ts:18-218`).
- **Langkah Spesifik**:
  1. Pelanggan yang sudah login mengakses `/app/support` di bawah proteksi SSR `AppSectionLayout` (`apps/web/app/app/layout.tsx:8-14`) melalui menu dropdown akun pada `AppWorkspace` (`apps/web/components/app-workspace.tsx:215-285`).
  2. Saat pelanggan mengirim form (`POST /api/support` -> `POST /customer/support`), backend mengekstrak sesi via `userFromCookie(sessionTokenFromReq(req), "user", context)` (`apps/api/src/routes/auth.ts:33-48, 359-368` & `apps/api/src/auth/service.ts:1323-1364`).
  3. Sistem memverifikasi rate limit Redis per `userId` (maksimal 5x per 30 menit) menggunakan `enforceRateLimit` (`apps/api/src/auth/rate-limit.ts:39-84`) dan `RateLimitConfig` (`packages/core/src/config/rate-limit.config.ts`).
  4. Sistem mengirim email via `EmailPort` (`apps/api/src/mail/smtp.ts`) ke `process.env.SUPPORT_EMAIL ?? "support@satulabs.id"` dengan header `From: "<email_pelanggan> via SatuLabs" <noreply@satulabs.id>` (atau menggunakan alamat envelope `SMTP_FROM` resmi agar lolos SPF/DKIM/DMARC alignment) dan `Reply-To: <email_pelanggan>`, serta mencatat log `SUPPORT_REQUEST_SENT` via `recordUserActivity` (`apps/api/src/activity/service.ts:16-49`).
- **Dampak Pengalaman Pengguna**: Pelanggan yang sudah login dapat mengirim tiket bantuan tanpa harus mengetik alamat email mereka sendiri (bebas risiko salah ketik atau spoofing email pengguna lain), dengan umpan balik jelas ketika berhasil terkirim atau ketika terkena batas pengiriman (rate limit 5x / 30 menit).

## Halaman & Endpoint Disentuh (owner/konsumen)
| Tipe | Path / Route | Peran Fitur Ini (Owner / Konsumen) | Detail Modifikasi / Panggilan |
|---|---|---|---|
| Halaman | `/app/support` (`apps/web/app/app/support/page.tsx` -> `apps/web/views/app/support/`) | **Owner** (`auth` / bersama `home`) | Halaman form pengaduan pelanggan terautentikasi di dalam `AppSectionLayout` (`apps/web/app/app/layout.tsx:8-14`). |
| Komponen Shell | `apps/web/components/app-workspace.tsx:190-298` | **Konsumen** (`auth` membaca `queryKeys.customerProfile()`) | Penambahan item menu navigasi ke `/app/support` tepat di bawah opsi Bahasa (`apps/web/components/app-workspace.tsx:215-282`). |
| Endpoint | `POST /api/support` -> `POST /customer/support` | **Owner** (`auth`) | Endpoint pengiriman tiket bantuan pelanggan (JSON body `{ category, message }`), wajib terdaftar di `apps/web/lib/api-mapping.ts:245-365`. |
| Endpoint | `GET /api/customer-profile` / `GET /api/user/profile` (`GET /customer/profile`) | **Owner** (`auth`) | Dikonsumsi oleh `AppWorkspace` (`apps/web/components/app-workspace.tsx:38-51`) dan view `/app/support` (jika menampilkan identitas akun aktif secara read-only). |
| Port / Adapter | `packages/core/src/ports/email.ts:1-5` & `apps/api/src/mail/smtp.ts:97-220` | **Owner** (`auth`) | Penambahan kontrak metode pengiriman email bantuan pada `EmailPort` dan implementasinya di `createSmtpMailer`. |
| Config | `packages/core/src/config/rate-limit.config.ts` & `packages/core/src/config/responses.config.ts` | **Owner** (`auth`) | Penambahan aturan rate limit `supportRequest` (5x per 30 menit, lockout 30 menit) dan definisi pesan respons/error terpusat. |

## Invariant Wajib Dijaga
- [ ] **Pencegahan Mutlak IDOR & Email Spoofing (ADR 0014)**: Endpoint `POST /customer/support` **DILARANG KERAS** membaca atau mempercayai `userId`, `email`, atau `displayName` dari JSON body maupun query string. Identitas pengirim (`session.user.id`, `session.user.email`, `session.user.displayName`) **WAJIB** diambil mutlak dari sesi server terverifikasi melalui `userFromCookie(sessionTokenFromReq(req), "user", context)` (`apps/api/src/routes/auth.ts:358-368, 386` & `apps/api/src/auth/service.ts:1323-1364`).
- [ ] **Penegakan Sesi Tunggal & Session Binding (`A006` / `A007` / `A019`)**:
  - Endpoint `POST /customer/support` wajib menolak request tanpa sesi valid, sesi kedaluwarsa, sesi yang telah dicabut oleh login perangkat baru (*single session enforcement* `createSingleSession` di `apps/api/src/auth/service.ts:72-103`), atau sesi yang gagal `verifySessionBinding` (`packages/core/src/auth/session-security.ts:147-172`) dengan HTTP `401 Unauthorized` (`A006`, `AuthResponses.errors.UNAUTHENTICATED` di `packages/core/src/config/responses.config.ts:51-55`).
  - Akun yang berstatus diblokir (`user.bannedAt != null` pada `apps/api/src/auth/service.ts:1353`) tidak boleh diizinkan mengirim email bantuan.
  - Tidak ada perubahan pada invariant `ensureNotLoggedIn` (`A019` HTTP 409 saat pengguna yang sudah login mencoba memanggil endpoint login kembali di `apps/api/src/auth/service.ts:160-195`).
- [ ] **Payload Hanya di JSON Body (ADR 0016)**: Kategori topik dan isi pesan pengaduan wajib dikirim melalui JSON body `POST /api/support` (`{ category, message }`), dilarang menggunakan query string (`?category=...&message=...`).
- [ ] **Kepatuhan Deliverabilitas Email, SPF/DKIM/DMARC Alignment & Sanitasi HTML (`apps/api/src/mail/smtp.ts`)**:
  - Alamat pengirim (`From`) harus mempertahankan domain autentikasi `@satulabs.id` (yakni `"<email_pelanggan> via SatuLabs" <noreply@satulabs.id>` atau mengekstrak domain address dari `SMTP_FROM`) agar tanda tangan kriptografis DKIM (`resolveDkimConfig` di `apps/api/src/mail/smtp.ts:78-91`) dan SPF alignment tetap lulus verifikasi DMARC.
  - Header `Reply-To` wajib disetel ke `<email_pelanggan>` dari `session.user.email` sehingga ketika tim support menekan tombol *Reply* di klien email, balasan langsung tertuju ke email pelanggan.
  - Header `To` wajib membaca `process.env.SUPPORT_EMAIL?.trim() || "support@satulabs.id"`.
  - Isi pesan pelanggan (`message`) dan `displayName` yang dirender ke dalam template HTML email (`renderEmailLayout` di `apps/api/src/mail/smtp.ts:12-70`) **WAJIB** di-*escape* (HTML entity escaping untuk `&`, `<`, `>`, `"`, `'`) guna mencegah HTML/XSS injection di klien email tim support, serta menyediakan versi plaintext (`text`) dan `messageId` kanonik RFC 5322 tanpa CSS spam trap `opacity: 0` (`apps/api/src/mail/smtp.ts:29-31, 93-95`).
  - Kegagalan pengiriman SMTP wajib ditangani secara terstandarisasi dan melempar kode error `A005` (`EMAIL_UNAVAILABLE`, HTTP 503 di `packages/core/src/config/responses.config.ts:46-50`).
- [ ] **Konfigurasi Rate Limit Terpusat (`RateLimitConfig`)**:
  - Aturan kuota pengiriman bantuan (maksimal 5x per 30 menit / 1800 detik per `userId`, lockout 30 menit / 1800 detik) wajib didefinisikan di `packages/core/src/config/rate-limit.config.ts` (bukan di-hardcode di dalam route/service) dan dieksekusi secara atomik melalui `enforceRateLimit(redis, "ratelimit:support:user:" + session.user.id, RateLimitConfig.supportRequest)` (`apps/api/src/auth/rate-limit.ts:39-84`). Saat terlampaui, kembalikan HTTP `429 Too Many Requests` dengan kode `A008` (`AuthResponses.errors.RATE_LIMITED`).
- [ ] **Kepatuhan Arsitektur Web (ADR 0011, ADR 0013, ADR 0017)**:
  - `apps/web/app/app/support/page.tsx` hanya berisi entry routing tipis; presentasi berada di `apps/web/views/app/support/`; logika state & mutasi form diisolasi ke custom hook controller di `apps/web/hooks/use-support.ts`.
  - Dilarang menggunakan inline style `style={{ ... }}` pada komponen baru di `apps/web` (gunakan Mantine props atau CSS Modules).
  - Wajib mendaftarkan pemetaan `POST /api/support` -> `/customer/support` di `apps/web/lib/api-mapping.ts`.
- [ ] **Observabilitas Non-Blocking (`UserActivityLog`)**:
  - Setelah email berhasil dikirim, catat aktivitas via `void recordUserActivity({ userId: session.user.id, action: "SUPPORT_REQUEST_SENT", req: ..., metadata: { category, messageLength } })` (`apps/api/src/activity/service.ts:16-49`) tanpa mengubah skema `prisma/schema.prisma`.

## Known Pitfalls
- **Potensi Kesalahan 1: Email Header Injection & HTML Injection pada Body Email Bantuan**:
  - *Deskripsi*: Menggabungkan `session.user.email` atau `displayName` langsung ke header `From` tanpa sanitasi karakter kutipan/baris baru (`\r`, `\n`, `"`), atau menyisipkan `message` pelanggan mentah ke dalam `renderEmailLayout` tanpa HTML escaping.
  - *Cara Menghindari*: Bersihkan karakter kontrol/kutipan pada display name di header `From: "${sanitizedEmail} via SatuLabs" <noreply@satulabs.id>`, validasi `category` hanya dari enum 5 topik resmi (`invoice`, `billing`, `generate`, `account`, `other`), dan lakukan HTML escaping penuh pada `message` sebelum dimasukkan ke `contentHtml`.
- **Potensi Kesalahan 2: Kegagalan Session Binding saat Request Melalui BFF Proxy Next.js**:
  - *Deskripsi*: `userFromCookie` memanggil `verifySessionBinding(session, context)` (`apps/api/src/auth/service.ts:1356-1361`). Jika route proxy BFF tidak meneruskan header `user-agent` dan IP klien, sesi dapat ditolak sebagai `401 Unauthorized` (lihat `docs/rca/RCA-2026-10-09-LOGIN-REDIRECT-BOUNCE.md`).
  - *Cara Menghindari*: Gunakan jalur BFF standar `/api/support` yang terdaftar di `apps/web/lib/api-mapping.ts` sehingga route handler `/api/[...path]/route.ts` meneruskan cookie `sid` dan forward headers secara utuh ke Fastify `/customer/support`.
- **Potensi Kesalahan 3: Penolakan DMARC / SPF jika `From` Menggunakan Domain Email Pelanggan**:
  - *Deskripsi*: Jika field `From` diisi langsung dengan `<email_pelanggan>` (misal `user@gmail.com`) alih-alih `<noreply@satulabs.id>`, server penerima akan menolak email karena server SMTP SatuLabs tidak berwenang mengirim atas nama `@gmail.com` (DMARC fail).
  - *Cara Menghindari*: Pastikan alamat email di dalam kurung sudut `<...>` pada header `From` tetap menggunakan alamat domain resmi (`noreply@satulabs.id` atau alamat dari `process.env.SMTP_FROM`), sedangkan `<email_pelanggan>` hanya ditempatkan sebagai Display Name (`"<email_pelanggan> via SatuLabs" <noreply@satulabs.id>`) dan sebagai alamat `Reply-To: <email_pelanggan>`.
- **Potensi Kesalahan 4: Rate Limit Dihitung Setelah Pengiriman SMTP atau Hanya di Klien**:
  - *Deskripsi*: Mengecek atau menaikkan counter rate limit hanya setelah SMTP selesai dapat membuka celah flood koneksi SMTP paralel bila user mengirim banyak request bersamaan.
  - *Cara Menghindari*: Jalankan `enforceRateLimit` di Redis setelah validasi input dasar (`category` & panjang `message` 10–2.000 karakter) dan **sebelum** memanggil `mailer.sendSupportEmail(...)`, sehingga request yang tidak valid (400) tidak menghabiskan kuota rate limit user, namun request valid yang melebihi 5x/30 menit langsung diblokir sebelum menyentuh SMTP.

## Skenario Wajib Diuji QA
1. **Skenario Positif (Happy Path — Pengiriman Bantuan Terautentikasi & Header Email)**:
   - *Langkah*: Login sebagai pelanggan terverifikasi, buka menu akun bawah sidebar, klik menu Bantuan (`/app/support`), pilih salah satu dari 5 kategori (`invoice`, `billing`, `generate`, `account`, `other`), isi pesan 10–2.000 karakter, lalu kirim (`POST /api/support`).
   - *Ekspektasi*:
     - Mengembalikan HTTP `200 OK` beserta `transaction_id`.
     - Email terkirim via `EmailPort` ke `support@satulabs.id` dengan subjek sesuai kategori (`[Bantuan: ...] - <email_pelanggan>`), `From: "<email_pelanggan> via SatuLabs" <noreply@satulabs.id>`, dan `Reply-To: <email_pelanggan>`.
     - Tercatat 1 baris baru di `UserActivityLog` dengan `action: "SUPPORT_REQUEST_SENT"` dan `userId` sesuai sesi aktif.
2. **Skenario Keamanan Anti-IDOR & Anti-Spoofing (ADR 0014)**:
   - *Langkah*: Pelanggan A (login dengan `userA@gmail.com`) mengirim `POST /api/support` dengan menyertakan field tambahan di JSON body: `{ "category": "account", "message": "Tes injeksi identitas", "email": "victim@gmail.com", "userId": "cuid_korban", "displayName": "Admin Palsu" }`.
   - *Ekspektasi*: Backend mengabaikan seluruh field identitas dari body; email yang dikirim ke `support@satulabs.id` dan log `UserActivityLog` tetap menggunakan `userA@gmail.com` dan `userId` milik Pelanggan A dari sesi server.
3. **Skenario Negatif (Akses Tanpa Sesi & Sesi Dicabut oleh Single Session Enforcement)**:
   - *Langkah*:
     1. Kirim `POST /api/support` tanpa cookie `sid` (unauthenticated).
     2. Login sebagai Pelanggan A di Perangkat 1, lalu login sebagai Pelanggan A di Perangkat 2 (sehingga sesi Perangkat 1 dicabut oleh `createSingleSession`), kemudian kirim `POST /api/support` menggunakan token sesi Perangkat 1 yang lama.
   - *Ekspektasi*: Kedua request ditolak dengan HTTP `401 Unauthorized` dan kode error `A006` (`UNAUTHENTICATED`). Akses langsung ke halaman `/app/support` tanpa sesi di-redirect ke `/`.
4. **Skenario Negatif (Rate Limiting 5x per 30 Menit & Validasi Payload)**:
   - *Langkah*:
     1. Kirim `POST /api/support` dengan `category` tidak valid atau `message` < 10 karakter / > 2.000 karakter, atau kirim parameter lewat query string `?category=invoice&message=...` dengan body kosong (ADR 0016).
     2. Kirim 5 request `POST /api/support` yang valid secara berturut-turut dari akun yang sama, lalu kirim request ke-6 dalam jendela 30 menit.
   - *Ekspektasi*:
     - Langkah (1) ditolak dengan HTTP `400 Bad Request` tanpa memotong kuota rate limit pengiriman.
     - Pada langkah (2), request ke-1 s.d. ke-5 berhasil (`200 OK`), sedangkan request ke-6 ditolak dengan HTTP `429 Too Many Requests` (kode `A008` `RATE_LIMITED`) dan tidak ada email ke-6 yang dikirim ke SMTP.
5. **Skenario Regresi Journey Autentikasi Terkait (OTP, Single Session `A019`, dan Profil)**:
   - *Langkah*: Jalankan pengujian regresi alur login perangkat baru (OTP `A016` -> validasi `OtpModal`), percobaan login ulang saat sesi masih aktif (`A019` HTTP 409), serta pembacaan/pembaruan profil di `/app/profile`.
   - *Ekspektasi*: Seluruh journey autentikasi eksisting tetap berjalan hijau tanpa regresi, serta peralihan bahasa (`id` / `en`) di menu sidebar `AppWorkspace` memperbarui label menu dan teks halaman `/app/support` secara reaktif.
