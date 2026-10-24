---
feature: auth
guardian: guardian-auth
doc_type: interview
source_commit: cb5f3d9
updated: 2026-10-23
tags: [guardian/auth, doc/interview]
---

# Job Desk & Wawancara Domain: Autentikasi & Pengguna (Auth)

Tanggal: 2026-10-23 · Penanggung Jawab: guardian-auth

## Ringkasan Job Desk

- Menyelenggarakan registrasi pengguna dengan verifikasi whitelist domain terpercaya (`@gmail.com`, `@yahoo.com`, `@ymail.com`) via `packages/core/src/auth/email.ts:43-54` dan penegakan kebijakan kata sandi kuat via `packages/core/src/auth/password.ts:18-29` serta `apps/api/src/auth/service.ts:203-313`.
- Mengelola alur verifikasi email pasca pendaftaran menggunakan token bertanda tangan kriptografis dengan masa aktif 24 jam via `apps/api/src/routes/auth.ts:160-187`, `apps/api/src/auth/service.ts:318-375`, dan antarmuka `apps/web/views/auth/components/email-validation-view.tsx:1-22` pada rute `apps/web/app/auth/email/page.tsx:1-20`.
- Memvalidasi kredensial masuk pengguna, mendeteksi perangkat baru atau login perdana, serta mengirimkan kode OTP 6-digit via `apps/api/src/routes/auth.ts:190-261`, `apps/api/src/auth/service.ts:389-591`, komponen `apps/web/components/otp-modal.tsx:1-155`, dan controller `apps/web/hooks/use-login.ts:14-118`.
- Menegakkan prinsip sesi tunggal (*single session enforcement*), mencabut seluruh sesi aktif terdahulu saat login berhasil, dan melempar respon `A019` (HTTP 409) jika permintaan login dikirim saat sesi sudah aktif (`packages/core/src/config/responses.config.ts:111-115`, `apps/api/src/auth/service.ts:72-103`, `apps/api/src/auth/service.ts:160-195`).
- Menerapkan batasan laju (*rate limiting*) pada pengiriman OTP maksimal 3 kali dalam 30 menit (`packages/core/src/config/rate-limit.config.ts:31-36`, `apps/api/src/auth/service.ts:549-553`, `apps/api/src/auth/service.ts:704-708`), serta mengunci kode challenge OTP secara permanen jika terjadi 3 kali kesalahan input berturut-turut (`packages/core/src/config/rate-limit.config.ts:42-47`, `apps/api/src/auth/service.ts:787-817`).
- Mengelola seluruh alur lupa kata sandi, validasi token reset (TTL 1 jam), jeda penolakan permintaan ganda (A021) dan cooldown 24 jam pasca ganti sandi (A022), konfirmasi sandi baru, serta ganti kata sandi mandiri (`packages/core/src/config/rate-limit.config.ts:86-110`, `packages/core/src/config/responses.config.ts:116-131`, `apps/api/src/routes/auth.ts:485-635`, `apps/api/src/auth/service.ts:1626-1830`, `apps/web/views/auth/components/reset-password-view.tsx:1-76`, `apps/web/app/auth/password/page.tsx:1-20`).
- Menyediakan manajemen profil pelanggan dengan perlindungan anti-IDOR yang mengikat identitas perubahan secara mutlak pada `session.userId` dari cookie sesi terenkripsi (`apps/api/src/routes/auth.ts:358-432`, `apps/api/src/auth/service.ts:1040-1090`, `apps/web/app/app/profile/page.tsx:1-12`, `apps/web/views/app/profile/components/account-settings.tsx:1-100`, `apps/web/lib/server-api.ts:93-116`).
- Mengintegrasikan autentikasi federasi Google OAuth 2.0 tanpa OTP melalui verifikasi `idToken` di backend Fastify, pemetaan akun via `googleSub`, dan perlindungan terhadap benturan metode login via `A034` (`docs/GOOGLE_LOGIN_ASSESSMENT.md:1-50`, `apps/api/src/routes/auth.ts:97-157`, `apps/api/src/auth/service.ts:881-1035`, `apps/web/lib/create-auth.ts:187-236`).
- Mengelola adapter NextAuth v5 sebagai lapisan pengelola sesi JWT di sisi Next.js yang meneruskan token `sid` API dan menyelaraskan header penerusan klien ke Fastify backend (`apps/web/auth.ts:1-3`, `apps/web/lib/auth-actions.ts:1-70`, `apps/web/lib/server-api.ts:44-81`, `apps/web/app/api/session/[...nextauth]/route.ts:1-4`).
- Mengoperasikan perimeter keamanan HTTP Basic Auth ketat di level Edge Middleware untuk seluruh rute `/admin` dan `/api/admin` (`apps/web/middleware.ts:24-56`).
- Mengelola alur masuk admin tanpa OTP (`apps/api/src/routes/admin.ts:112-164`, `apps/api/src/auth/service.ts:1399-1480`, `apps/web/views/admin/components/admin-login-form.tsx:1-42`, `apps/web/app/admin/login/page.tsx:1-5`), daftar pengguna `/admin/users` (`apps/api/src/routes/admin.ts:199-258`, `apps/web/app/admin/users/page.tsx:1-84`), detail profil pengguna `/admin/users/[id]` (`apps/api/src/routes/admin.ts:361-372`, `apps/api/src/admin/service.ts:618-638`, `apps/web/app/admin/users/[id]/page.tsx:1-40`), serta konfigurasi akun reviewer/tester payment gateway pada `/admin/settings` (`apps/api/src/routes/admin.ts:336-360`, `apps/web/views/admin/settings/components/tester-account-form.tsx:1-80`).

---

## Interview

### Q1: Tanggung jawab utama (1 kalimat)
> Apa mandat tunggal dari fitur ini di dalam sistem?

Autentikasi & Pengguna (Auth) bertanggung jawab penuh atas tata kelola siklus hidup identitas pengguna dan administrator: pendaftaran ber-whitelist, verifikasi email, login berkredensial & Google OAuth dengan pengenalan perangkat dan challenge OTP, penegakan sesi tunggal (*single session*), pemulihan kata sandi, proteksi profil anti-IDOR, adapter sesi NextAuth, perimeter Basic Auth admin, serta manajemen akun administratif.
*Bukti:* `apps/api/src/routes/auth.ts:51-54` & `apps/web/lib/create-auth.ts:1-7`

### Q2: Halaman yang dipegang
> Rute halaman apa saja yang secara penuh dimiliki oleh fitur ini?

- `/auth/email` — Halaman konfirmasi dan validasi token aktivasi email pengguna (`apps/web/app/auth/email/page.tsx:1-20`).
- `/auth/password` — Halaman formulir pengisian kata sandi baru pasca-validasi token reset (`apps/web/app/auth/password/page.tsx:1-20`).
- `/app/profile` — Halaman pengaturan profil pelanggan, data diri, preferensi Spicy Mode, dan ubah sandi (`apps/web/app/app/profile/page.tsx:1-12`).
- `/admin/login` — Halaman redirect login internal admin yang mengarahkan ke gerbang `/admin` (`apps/web/app/admin/login/page.tsx:1-5`).
- `/admin/users` — Halaman direktori pengelolaan daftar pengguna terdaftar untuk administrator (`apps/web/app/admin/users/page.tsx:1-84`).
- `/admin/users/[id]` — Halaman rincian profil pengguna spesifik, riwayat status, dan audit aktivitas (`apps/web/app/admin/users/[id]/page.tsx:1-40`).
- Komponen Dialog Modal Publik: Modal Masuk (`apps/web/views/landing/components/login-modal.tsx:1-173`), Modal Registrasi (`apps/web/views/landing/components/register-modal.tsx:1-100`), Modal Lupa Sandi (`apps/web/views/landing/components/forgot-password-modal.tsx:1-70`), serta Modal Challenge OTP 6 Digit (`apps/web/components/otp-modal.tsx:1-155`).
- Section Tester Account pada Panel Pengaturan: `AdminTesterAccountForm` di rute `/admin/settings` (`apps/web/views/admin/settings/components/tester-account-form.tsx:1-80`).

### Q3: Hook/controller
> Custom hooks atau controller apa saja di sisi klien yang mengelola logika antarmuka fitur ini?

- `useLogin` — Controller alur masuk kredensial, hashing klien SHA-256, transisi pembukaan modal OTP perangkat baru, timer cooldown kirim ulang kode 60 detik, dan invalidasi query cache pasca-login (`apps/web/hooks/use-login.ts:14-118`).
- `useRegister` — Controller pendaftaran akun, validasi format password di sisi browser, persetujuan usia 18+, dan eksekusi hashing SHA-256 klien sebelum pengiriman payload (`apps/web/hooks/use-register.ts:8-60`).
- `useForgotPassword` — Controller permintaan pengiriman tautan pemulihan kata sandi ke email pengguna (`apps/web/hooks/use-forgot-password.ts:6-50`).
- `useResetPassword` — Controller validasi keabsahan token reset kata sandi dari URL dan eksekusi penetapan kata sandi baru (`apps/web/hooks/use-reset-password.ts:8-96`).
- `useAdminLogin` — Controller login kredensial administrator tanpa tahapan OTP menuju panel dashboard admin (`apps/web/hooks/use-admin-login.ts:8-53`).

### Q4: Endpoint milik sendiri
> Endpoint API apa saja yang status kepemilikannya penuh dipegang oleh fitur ini?

| Method | FE Path | BE Path | Handler Backend | Bukti File:Baris |
|---|---|---|---|---|
| `POST` | `/api/user/register` / `/api/customer/register` | `/customer/register` | `handleRegister` | `apps/api/src/routes/auth.ts:59-94` |
| `POST` | Server-to-server (NextAuth) | `/auth/google` | inline Google OAuth handler | `apps/api/src/routes/auth.ts:100-157` |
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
| `POST` | `/api/admin/login` | `/admin/login` | `handleAdminLogin` | `apps/api/src/routes/admin.ts:115-163` |
| `POST` | `/api/admin/auth/logout` | `/admin/logout` | `handleAdminLogout` | `apps/api/src/routes/admin.ts:168-185` |
| `GET` | `/api/admin/me` | `/admin/me` | `handleAdminMe` | `apps/api/src/routes/admin.ts:82` |
| `GET` | `/api/admin/users` / `/api/admin/customer/list` | `/admin/users` | `handleListUsers` | `apps/api/src/routes/admin.ts:201-258` |
| `GET` | `/api/admin/users/:id` | `/admin/users/:id` | `handleGetUser` | `apps/api/src/routes/admin.ts:361-370` |
| `GET` | `/api/admin/settings/tester-account` | `/admin/settings/tester-account` | `handleGetTesterAccount` | `apps/api/src/routes/admin.ts:330-336` |
| `PUT` | `/api/admin/settings/tester-account` | `/admin/settings/tester-account` | `handlePutTesterAccount` | `apps/api/src/routes/admin.ts:338-359` |
| `PATCH` | `/api/admin/settings/tester-account` | `/admin/settings/tester-account` | `handlePutTesterAccount` | `apps/api/src/routes/admin.ts:359` |

### Q5: Endpoint guardian lain yang dikonsumsi
> Endpoint milik guardian fitur lain apa saja yang dipanggil atau dibutuhkan oleh antarmuka/komponen fitur ini?

| Method | FE Path | BE Path | Owner Asli | Dipanggil Dari (File:Baris) | Alasan Konsumsi |
|---|---|---|---|---|---|
| `GET` | `/api/admin/users/:id/activities` | `/admin/users/:id/activities` | home | `apps/web/views/admin/users/components/user-activity-table.tsx:74` | Menampilkan tabel jejak audit riwayat aktivitas pada halaman detail user admin (`/admin/users/[id]`) |
| `POST` | `/api/admin/users/:id/wallet/adjust` | `/admin/topup/poin/:id` | billing | `apps/web/views/admin/users/components/user-detail.tsx:59` | Tombol aksi penyesuaian manual saldo koin pengguna oleh admin di `/admin/users/[id]` |
| `POST` | `/api/admin/users/:id/cooldown/reset` | `/admin/users/:id/cooldown/reset` | generate | `apps/web/views/admin/users/components/user-detail.tsx:90` | Tombol reset batas waktu cooldown generate studio pengguna oleh admin di `/admin/users/[id]` |

### Q6: Model Prisma yang disentuh
> Tabel atau entitas Prisma database apa saja yang dibaca atau dimodifikasi oleh fitur ini?

- `User` — `prisma/schema.prisma:75-115` (Penyimpanan akun, email, passwordHash scrypt, googleSub, authProvider, role, bannedAt, lastLoginAt, lastDeviceId; Akses: Create/Read/Update via `apps/api/src/auth/service.ts:267-277`, `apps/api/src/auth/service.ts:954-1010`, `apps/api/src/admin/service.ts:619-634`).
- `Session` — `prisma/schema.prisma:152-164` (Sesi aktif pengguna/admin terikat tokenHash, ip, userAgent, expiresAt; Akses: Create/Purge via `apps/api/src/auth/service.ts:85-103`).
- `EmailVerificationToken` — `prisma/schema.prisma:117-127` (Token verifikasi pendaftaran email 24 jam; Akses: Create/Consume via `apps/api/src/auth/service.ts:283-295` dan `apps/api/src/auth/service.ts:346-350`).
- `OtpChallenge` — `prisma/schema.prisma:166-177` (Tantangan kode OTP 6-digit terenkripsi, batas 3 percobaan, TTL 10-15 menit; Akses: Create/Attempt/Consume via `apps/api/src/auth/service.ts:558-571` dan `apps/api/src/auth/service.ts:788-827`).
- `PasswordResetToken` — `prisma/schema.prisma:129-140` (Token satu kali pakai untuk reset password; Akses: Create/Consume via `apps/api/src/auth/service.ts:1677-1690` dan `apps/api/src/auth/service.ts:1748-1762`).

### Q7: Invariant/ADR yang dijaga
> Aturan arsitektur fundamental atau keputusan ADR apa saja yang wajib selalu ditegakkan tanpa kompromi?

1. **Whitelist Domain Email Konsumen Terpercaya**:
   - Pendaftaran akun pelanggan (`POST /customer/register`) wajib menggunakan domain resmi: `@gmail.com`, `@googlemail.com`, `@yahoo.com`, atau `@ymail.com` (`packages/core/src/auth/email.ts:43-54`). Domain email temporer/disposable dan domain yang tidak terdaftar otomatis ditolak dengan kode `A010` (`packages/core/src/config/responses.config.ts:66-70`).
2. **Kebijakan Kompleksitas Kata Sandi Terpusat**:
   - Kata sandi wajib minimal 8 karakter, memiliki setidaknya 1 huruf kapital `[A-Z]`, dan memiliki setidaknya 1 digit angka `[0-9]` (`packages/core/src/auth/password.ts:18-29`). Pelanggaran kriteria ditolak dengan kode `A011` (`packages/core/src/config/responses.config.ts:71-75`).
3. **Penegakan Sesi Tunggal (*Single Session Enforcement*)**:
   - Satu pengguna hanya diizinkan memiliki 1 sesi aktif per *kind* ("user" atau "admin"). Saat login berhasil atau validasi OTP sukses, seluruh sesi terdahulu dihapus secara atomik menggunakan transaksi dengan pessimistic row-lock `FOR UPDATE` (`apps/api/src/auth/service.ts:81-91`).
   - Jika permintaan login dikirim dari peramban yang sudah memegang cookie/token sesi aktif, permintaan ditolak dengan kode `A019` (HTTP 409) (`packages/core/src/config/responses.config.ts:111-115` & `apps/api/src/auth/service.ts:185-194`).
4. **Perlindungan Anti-IDOR pada Profil dan Kata Sandi**:
   - Pembaruan profil (`PATCH /customer/profile`) dan perubahan kata sandi (`POST /customer/password-change`) sama sekali mengabaikan parameter `userId` dari request body klien; identitas diambil secara mutlak dari token sesi terverifikasi `session.user.id` (`apps/api/src/routes/auth.ts:386-402` & `apps/api/src/routes/auth.ts:487-507`).
5. **Autentikasi Admin Basic Auth Tanpa OTP**:
   - Akun admin wajib dilindungi Basic Auth di edge middleware (`apps/web/middleware.ts:24-56`) menggunakan konstanta string comparison tahan timing attack (`apps/web/middleware.ts:9-19`). Login admin di backend Fastify memvalidasi kredensial password tanpa memerlukan OTP email (`apps/api/src/routes/admin.ts:112-114` & `apps/api/src/auth/service.ts:1409-1479`).
6. **NextAuth Hanya Sebagai Pembungkus Sesi (ADR 0012)**:
   - Sesi database asli mutlak berada di tabel `Session` backend Fastify (`apps/api/src/auth/service.ts:94-103`). NextAuth di sisi web (`apps/web/lib/create-auth.ts:248-261`) hanya membungkus token `sid` API ke dalam JWT cookie.

### Q8: Yang tidak boleh dilakukan
> Batasan keras (*boundaries*) atau anti-pola apa saja yang dilarang dilakukan di dalam domain fitur ini?

- [ ] Membiarkan pendaftaran akun dengan email non-whitelist atau disposable email provider — Bukti batasan: `packages/core/src/auth/email.ts:43-54` & `apps/api/src/auth/service.ts:213-219`.
- [ ] Mengizinkan login multi-sesi bersamaan untuk satu akun pelanggan tanpa mencabut sesi lama — Bukti batasan: `apps/api/src/auth/service.ts:85-91`.
- [ ] Mengizinkan pengguna yang sudah login untuk memanggil alur masuk kembali tanpa logout terlebih dahulu (wajib throw `A019`) — Bukti batasan: `apps/api/src/auth/service.ts:185-194`.
- [ ] Memproses perubahan data pengguna lain dengan membaca `userId` dari JSON body (wajib anti-IDOR via sesi) — Bukti batasan: `apps/api/src/routes/auth.ts:386-399`.
- [ ] Memperbolehkan percobaan input OTP lebih dari 3 kali saat challenge aktif (wajib lock dengan `A004`) — Bukti batasan: `packages/core/src/config/rate-limit.config.ts:42-47` & `apps/api/src/auth/service.ts:787-805`.
- [ ] Memperbolehkan pengiriman ulang OTP lebih dari 3 kali dalam 30 menit (wajib throw `A008`) — Bukti batasan: `packages/core/src/config/rate-limit.config.ts:31-36` & `apps/api/src/auth/service.ts:549-553`.
- [ ] Mengekspos endpoint internal `/auth/google` langsung ke internet melalui BFF proxy (wajib internal server-to-server) — Bukti batasan: `apps/web/app/api/[...path]/route.ts:32-35`.

### Q9: Kode error yang mungkin keluar
> Kode error spesifik (@ai-gen-free/core atau HTTP error) apa saja yang diproduksi oleh domain fitur ini?

Dikutip langsung dari `packages/core/src/config/responses.config.ts:21-157` dan `packages/core/src/config/rate-limit.config.ts:18-111`:

| Kode Error | HTTP Status | Pesan Resmi Konfigurasi | Kondisi Pemicu | Bukti File:Baris |
|---|---|---|---|---|
| `A001` | 400 | "Format email tidak valid." | Format email tidak memenuhi RFC / regex email standar | `packages/core/src/config/responses.config.ts:22-25` |
| `A002` | 400 | "Kode OTP salah." | Input kode 6-digit OTP tidak cocok dengan hash yang tersimpan | `packages/core/src/config/responses.config.ts:26-30` |
| `A003` | 400 | "Kode OTP telah kedaluwarsa. Silakan minta kode baru." | Masa aktif kode OTP terlampaui (> 10-15 menit) | `packages/core/src/config/responses.config.ts:31-35` |
| `A004` | 429 | "Kode OTP terkunci karena telah 3x salah input. Silakan minta kode baru." | Pengguna 3 kali berturut-turut salah memasukkan kode OTP | `packages/core/src/config/responses.config.ts:36-40` |
| `A005` | 503 | "Layanan email sedang tidak tersedia. Coba lagi nanti." | Layanan SMTP / mailer transporter gagal mengirimkan email | `packages/core/src/config/responses.config.ts:46-50` |
| `A006` | 401 | "Sesi tidak valid atau telah berakhir. Silakan masuk kembali." | Token sesi tidak ditemukan, kedaluwarsa, atau dibatalkan | `packages/core/src/config/responses.config.ts:51-55` |
| `A007` | 403 | "Akses ditolak atau akun dinonaktifkan." | Akun terkena ban (`bannedAt`) atau secret internal tidak cocok | `packages/core/src/config/responses.config.ts:56-60` |
| `A008` | 429 | "Terlalu banyak permintaan. Silakan tunggu beberapa saat." | Melewati batas laju request OTP (3x/30 min) atau reset password | `packages/core/src/config/responses.config.ts:61-65` |
| `A010` | 400 | "Pendaftaran hanya diperbolehkan menggunakan email resmi @gmail.com, @yahoo.com, atau @ymail.com." | Domain email registrasi di luar daftar whitelist | `packages/core/src/config/responses.config.ts:66-70` |
| `A011` | 400 | "Kata sandi minimal 8 karakter dan harus mengandung setidaknya 1 huruf kapital dan 1 angka." | Sandi tidak memenuhi syarat minimal 8 karakter, 1 kapital, 1 angka | `packages/core/src/config/responses.config.ts:71-75` |
| `A012` | 401 | "Kata sandi yang Anda masukkan salah." | Verifikasi scrypt hash sandi terhadap input kata sandi tidak cocok | `packages/core/src/config/responses.config.ts:76-80` |
| `A013` | 403 | "Email belum diverifikasi. Silakan cek kotak masuk email Anda dan lakukan verifikasi terlebih dahulu." | Percobaan login pelanggan saat `emailVerifiedAt` masih bernilai null | `packages/core/src/config/responses.config.ts:81-85` |
| `A014` | 409 | "Email ini sudah terdaftar. Silakan langsung masuk atau gunakan email lain." | Pendaftaran akun dengan email yang sudah diverifikasi sebelumnya | `packages/core/src/config/responses.config.ts:86-90` |
| `A015` | 400 | "Tautan atau token verifikasi email tidak valid atau sudah kedaluwarsa." | Token aktivasi email tidak ditemukan atau sudah hangus | `packages/core/src/config/responses.config.ts:91-95` |
| `A016` | 200 | "Kode verifikasi telah dikirim ke email Anda. Cek folder Inbox atau Spam email Anda." | Perangkat baru / login perdana membutuhkan validasi OTP 6-digit | `packages/core/src/config/responses.config.ts:96-100` |
| `A017` | 400 | "Data profil yang dimasukkan tidak valid." | Payload update profil pengguna gagal validasi skema | `packages/core/src/config/responses.config.ts:101-105` |
| `A018` | 404 | "Email belum terdaftar." | Permintaan lupa kata sandi dengan email yang tidak terdaftar | `packages/core/src/config/responses.config.ts:106-110` |
| `A019` | 409 | "Akun Anda saat ini sudah dalam keadaan masuk (login). Silakan keluar (logout) terlebih dahulu." | Percobaan login dikirim saat request membawa token sesi aktif | `packages/core/src/config/responses.config.ts:111-115` |
| `A020` | 429 | "Kode OTP sebelumnya masih berlaku. Silakan periksa email Anda atau tunggu hingga kode kedaluwarsa sebelum meminta ulang." | Permintaan kirim ulang saat challenge OTP sebelumnya masih hidup | `packages/core/src/config/responses.config.ts:41-45` |
| `A021` | 429 | "Permintaan reset kata sandi masih berlaku. Periksa email Anda atau tunggu hingga jeda berakhir sebelum meminta ulang." | Token reset kata sandi pending masih aktif (< 1 jam) | `packages/core/src/config/responses.config.ts:116-121` |
| `A022` | 429 | "Reset kata sandi baru saja berhasil. Silakan coba lagi setelah 24 jam." | Akun masih berada dalam masa cooldown 24 jam pasca ganti sandi | `packages/core/src/config/responses.config.ts:122-126` |
| `A023` | 400 | "Tautan reset tidak valid atau sudah kedaluwarsa." | Token reset sandi pada URL tidak ditemukan di basis data | `packages/core/src/config/responses.config.ts:127-131` |
| `A034` | 409 | "Akun kamu sudah terdaftar, silakan masuk menggunakan metode lain." | Konflik metode login: terdaftar kata sandi mencoba masuk via Google | `packages/core/src/config/responses.config.ts:152-156` |

*Kutipan Konfigurasi Batasan Laju (`RateLimitConfig`)*:
- Request OTP: Maksimal 3x percobaan dalam jendela 1800 detik (30 menit) dan lockout 1800 detik (`packages/core/src/config/rate-limit.config.ts:31-36`).
- Validasi Input OTP: Maksimal 3x percobaan salah sebelum OTP dikunci permanen (`packages/core/src/config/rate-limit.config.ts:42-47`).
- Reset Password Pending: Jeda token pending aktif selama 3600 detik (1 jam) (`packages/core/src/config/rate-limit.config.ts:92`).
- Reset Password Cooldown: Jeda 86400 detik (24 jam) setelah sandi berhasil diubah (`packages/core/src/config/rate-limit.config.ts:98`).
- Reset Password IP: Maksimal 3x per jam per alamat IP (`packages/core/src/config/rate-limit.config.ts:104-110`).

### Q10: Event realtime/queue/webhook
> Event asinkron apa saja yang dipancarkan atau ditangani (SSE, Redis/BullMQ queue, atau webhook gateway)?

- **Redis**: Penyimpanan laju rate limiting berbasis kunci waktu kedaluwarsa (`ratelimit:login:*`, `ratelimit:otp:request:*`, `ratelimit:password-reset:ip:*`) via `apps/api/src/auth/service.ts:413-416` & `apps/api/src/auth/service.ts:550-553`.
- **Pencatatan Aktivitas Non-blocking**: Pemancaran event audit interaksi autentikasi (`auth.login`, `auth.otp_verify`, `auth.google.login`, `auth.password_reset_confirmed`) secara asinkron tanpa memblokir siklus respon klien via `apps/api/src/auth/service.ts:605-612` & `apps/api/src/auth/service.ts:849-856`.
- **Email Asynchronous Dispatch**: Pengiriman email aktivasi, OTP 6 digit, dan link reset kata sandi via adapter `mailer.sendVerificationEmail`, `mailer.sendOtp`, dan `mailer.sendPasswordResetEmail` (`apps/api/src/auth/service.ts:297-307`, `apps/api/src/auth/service.ts:573-583`, `apps/api/src/auth/service.ts:1692-1706`).

### Q11: Insiden/RCA yang pernah terjadi
> Insiden atau kegagalan apa yang pernah terdokumentasi dan apa pelajaran yang dipetik?

- [[../../rca/RCA-2026-10-09-LOGIN-REDIRECT-BOUNCE.md|RCA: Login & OTP Redirect Bounce ke Landing Page]]
  - *Deskripsi Masalah*: Pengguna yang telah berhasil memasukkan kata sandi dan memvalidasi OTP 6 digit terlempar kembali (*bounce*) ke beranda publik `/` alih-alih masuk ke `/app/generate`.
  - *Akar Masalah*: Fungsi `isAutomatedToolUserAgent()` di `packages/core/src/auth/session-security.ts` mendeteksi runtime `undici`/`node-fetch` dari Next.js Server Component sebagai bot/session hijacking, perbedaan subnet IP Docker internal vs IP publik klien, serta ketiadaan forward headers di `apps/web/lib/server-api.ts`.
  - *Pelajaran Arsitektur*: Seluruh Server Component yang memanggil API wajib memanggil `getForwardHeaders()` dan meneruskan cookie sesi `sid` secara utuh (`apps/web/lib/server-api.ts:17-42`).

### Q12: Titik telusur pertama saat ada laporan "fitur rusak"
> Jika ada tiket keluhan atau laporan error dari user, berkas kode atau log mana yang harus diperiksa pertama kali?

1. **Titik Entri Modal & Controller Frontend**:
   - `apps/web/hooks/use-login.ts:69-118` (penanganan submit login & transisi modal OTP).
   - `apps/web/components/otp-modal.tsx:40-90` (antarmuka input 6-digit OTP).
   - `apps/web/views/landing/components/login-modal.tsx:45-120` (interaksi tombol masuk & federasi Google).
2. **Titik Entri Adapter & Middleware Web**:
   - `apps/web/lib/server-api.ts:44-81` (`fetchUserApi` & penerusan header kontekstual).
   - `apps/web/lib/create-auth.ts:197-236` (callback pertukaran Google OAuth `signIn`).
   - `apps/web/middleware.ts:24-56` (pemeriksaan Basic Auth rute admin).
3. **Titik Eksekusi Logika Backend Fastify**:
   - `apps/api/src/routes/auth.ts:190-261` (rute `/customer/login`).
   - `apps/api/src/auth/service.ts:389-619` (`loginUser`, deteksi ganti device, dan penerbitan OTP).
   - `apps/api/src/auth/service.ts:748-860` (`validateOtp`, pengecekan percobaan, dan pencabutan sesi lama).
   - `apps/api/src/auth/service.ts:72-103` (`createSingleSession` dan row-lock transaksi PostgreSQL).
