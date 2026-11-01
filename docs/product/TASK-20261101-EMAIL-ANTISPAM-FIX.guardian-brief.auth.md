---
doc_type: guardian-brief
template_name: guardian-brief
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
feature: auth
guardian: guardian-auth
status: Pre-Flight Brief
source_commit: 5c6e501101954fe5fad46a904b857bcca9c2d09f
date: 2026-11-01
---

# Guardian Brief: `TASK-20261101-EMAIL-ANTISPAM-FIX` — Fitur Autentikasi & Pengguna (Auth)

Tanggal: 2026-11-01 · Guardian: `guardian-auth` · Status: Pre-Flight Brief

## Unit
- **Unit ID**: `TASK-20261101-EMAIL-ANTISPAM-FIX`
- **Judul Permohonan**: Pembersihan Template Email Anti-Spam (Preheader & Kontras Rendah), Sanitasi Display Name Header Pengirim (`FROM_NAME_HAS_EMAIL`), dan Konfigurasi SMTP Hostinger (`smtp.hostinger.com:465`) untuk Integritas PTR/FCrDNS
- **Tipe Perubahan**: `perbaikan_bug` | `refaktor`
- **Deskripsi Ringkas**: Mengatasi keluhan di mana email transaksional SatuLabs (OTP login perangkat baru, tautan verifikasi aktivasi akun, tautan reset kata sandi, dan notifikasi tiket bantuan pelanggan) selalu masuk ke folder SPAM/Junk atau tertahan oleh filter reputasi penyedia email (khususnya Yahoo Mail dan Google Mail). Perbaikan mengadopsi **Opsi A** yang mencakup:
  1. Pembersihan template email di `apps/api/src/mail/smtp.ts`: Menghapus trik preheader `font-size: 1px` dan warna teks yang sama persis dengan warna latar belakang (`color: #0d0f14;` pada background `#0d0f14;`) yang memicu deteksi heuristik filter anti-spam SpamAssassin / filter Bayes (`HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`).
  2. Sanitasi header pengirim email bantuan pelanggan (`sendSupportEmail`): Mengubah Display Name pada header `From` agar tidak memuat alamat email mentah berkarakter `@` (misalnya `"user@gmail.com via SatuLabs"`) yang memicu penalti skor spam `FROM_NAME_HAS_EMAIL`. Display Name disanitasi menjadi nama akun atau username tanpa `@` (misalnya `"Budi Santoso via SatuLabs"` atau `"user via SatuLabs"`), sementara alamat email asli pengguna tetap dipertahankan pada header `Reply-To`.
  3. Konfigurasi SMTP Hostinger (`smtp.hostinger.com:465`): Memastikan transporter SMTP dan dokumentasi environment menggunakan relay resmi Hostinger dengan SSL/TLS implisit di port 465 untuk menjamin keselarasan PTR (*Reverse DNS*) dan FCrDNS (*Forward-Confirmed reverse DNS*) di Yahoo, Google, dan pengiriman internal Hostinger.

## Journey Terdampak
- **Journey Utama**:
  - `Journey 1: Registrasi & Aktivasi Akun` (`docs/knowledge/02-auth/Journey-Flow.md#1-alur-pendaftaran-akun-baru-register-activation`)
  - `Journey 2: Login Kredensial & OTP Perangkat Baru` (`docs/knowledge/02-auth/Journey-Flow.md#2-alur-login-kredensial--tantangan-otp-perangkat-baru`)
  - `Journey 5: Reset & Ubah Kata Sandi` (`docs/knowledge/02-auth/Journey-Flow.md#5-alur-pemulihan--pengubahan-kata-sandi-password-reset--change`)
  - `Journey Layanan Bantuan Pelanggan` (`/app/support` & `POST /customer/support`) (`docs/knowledge/02-auth/Capabilities-And-Boundaries.md:61-66`)
- **Langkah Spesifik**:
  1. **Pengiriman Email Verifikasi Registrasi**: Pemanggilan `mailer.sendVerificationEmail(email, token, verifyUrl)` pada `apps/api/src/auth/service.ts:298` setelah `POST /customer/register`.
  2. **Pengiriman OTP Tantangan Login & Resend**: Pemanggilan `mailer.sendOtp(email, code)` pada `apps/api/src/auth/service.ts:574` (saat login memicu `A016`) dan pada `apps/api/src/auth/service.ts:729` (saat `POST /auth/otp`).
  3. **Pengiriman Email Reset Sandi**: Pemanggilan `mailer.sendPasswordResetEmail(email, token, resetUrl)` pada `apps/api/src/auth/service.ts:1693` setelah `POST /auth/password-reset`.
  4. **Pengiriman Tiket Bantuan Pelanggan**: Pemanggilan `mailer.sendSupportEmail(params)` pada `apps/api/src/auth/service.ts:1964` setelah `POST /customer/support`.
- **Dampak Pengalaman Pengguna**:
  - Seluruh email transaksional mendarat langsung di Inbox utama pelanggan secara reliabel tanpa terperangkap di folder SPAM / Junk.
  - Mengeliminasi friksi autentikasi di mana pengguna tidak dapat login karena OTP tidak diterima, atau berulang kali meminta OTP hingga terkena rate limit `A008` (3x per 30 menit) dan lockout `A004`.
  - Memastikan tiket bantuan pelanggan yang dikirim ke `support@satulabs.id` tidak ditandai sebagai spam atau phishing oleh mail client tim operasional.

## Halaman & Endpoint Disentuh (owner/konsumen)

| Tipe | Path / Route | Peran Fitur Ini (Owner / Konsumen) | Detail Modifikasi / Panggilan |
|---|---|---|---|
| Port Adapter | `apps/api/src/mail/smtp.ts` | **Owner** (`guardian-auth`) | 1. Modifikasi `renderEmailLayout`: menghapus trik `font-size: 1px` dan `color: #0d0f14;` pada preheader container; beralih ke struktur preheader standar modern tanpa atribut kontras rendah.<br>2. Modifikasi `sendSupportEmail`: sanitasi header `From` agar Display Name tidak memuat karakter `@` (`FROM_NAME_HAS_EMAIL` fix).<br>3. Pembaruan default/konfigurasi koneksi SMTP Hostinger (`smtp.hostinger.com:465`, `secure: true`). |
| Port Contract | `packages/core/src/ports/email.ts` | **Owner** (`guardian-auth`) | Kontrak `EmailPort` tetap stabil (tidak ada perubahan signature). |
| Endpoint | `POST /customer/register` | **Owner** (`guardian-auth`) | Mengirimkan email aktivasi yang bebas penalti spam filter. |
| Endpoint | `POST /customer/login` & `POST /auth/otp` | **Owner** (`guardian-auth`) | Mengirimkan email OTP 6-digit dengan deliverabilitas tinggi. |
| Endpoint | `POST /auth/password-reset` | **Owner** (`guardian-auth`) | Mengirimkan email pemulihan kata sandi dengan template bersih. |
| Endpoint | `POST /customer/support` | **Owner** (`guardian-auth`) | Mengirimkan email tiket pengaduan dengan header `From` yang disanitasi. |
| Unit Test | `apps/api/src/mail/smtp.test.ts` | **Owner** (`guardian-auth`) | Pembaruan pengujian unit untuk memverifikasi ketiadaan `font-size: 1px`, ketiadaan `@` di dalam Display Name header `From`, dan keselarasan dengan aturan anti-spam baru. |
| Environment | `.env.example` | **Owner** (`guardian-auth`) | Dokumentasi konfigurasi SMTP Hostinger (`SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`). |

## Invariant Wajib Dijaga

- [ ] **Kepatuhan Email Header RFC 5322 & Anti-Spam Heuristics (`apps/api/src/mail/smtp.ts`)**:
  - **Pemberantasan Low Contrast & Tiny Font Trap**: Template layout email dilarang menggunakan teks tersembunyi dengan ukuran `font-size: 1px` atau warna font yang identik dengan background (`#0d0f14` di atas `#0d0f14`). Atribut penipuan visual ini memicu penalti skor SpamAssassin `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`. Preheader harus disembunyikan menggunakan CSS display standar klien email modern (`display: none; max-height: 0px; overflow: hidden; mso-hide: all;`) tanpa manipulasi warna atau ukuran 1px.
  - **Pemberantasan Email Address di Display Name (`FROM_NAME_HAS_EMAIL`)**: Header `From` pada `sendSupportEmail` **DILARANG** memuat karakter `@` di dalam Display Name (contoh salah: `"user@gmail.com via SatuLabs"`). Format yang diizinkan adalah nama akun tersanitasi (misal `"${cleanDisplayName} via SatuLabs"`) atau jika tidak ada nama tampilan, gunakan prefix username sebelum `@` (misal `"${cleanUserEmail.split('@')[0]} via SatuLabs"`).
  - **Preservasi DMARC & SPF Alignment**: Alamat email envelope pada header `From` wajib tetap mempertahankan domain resmi SatuLabs (`<noreply@satulabs.id>` atau diekstrak dari `SMTP_FROM`). Email asli pengguna **WAJIB** diletakkan pada `Reply-To: <cleanUserEmail>` agar balasan operasional langsung mengarah ke pengguna tanpa merusak verifikasi DMARC.
  - **Preservasi RFC 5322 Message-ID**: Seluruh email transaksional wajib menyertakan `Message-ID` kanonik `<auth-${tag}-${Date.now()}-${uuid}@satulabs.id>`.
  - **MIME Multipart/Alternative**: Seluruh email wajib menyertakan versi `text` (plaintext) mendampingi `html`.
- [ ] **Integritas Koneksi SMTP Hostinger (`smtp.hostinger.com:465`) (ADR 0012)**:
  - Transporter SMTP wajib mendukung koneksi Implicit TLS di port 465 (`secure: true`). Fungsi `smtpSecure()` di `apps/api/src/mail/smtp.ts:34-39` harus memastikan `Number(process.env.SMTP_PORT) === 465` menghasilkan `secure: true`.
  - Hostinger SMTP memiliki FCrDNS dan PTR resmi yang telah terverifikasi oleh Yahoo dan Google.
  - Dilarang meng-hardcode password/kredensial ke dalam file kode produk; seluruh kredensial dibaca dinamis dari variabel lingkungan (`SMTP_USER`, `SMTP_PASS`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`).
- [ ] **Pencegahan Mutlak IDOR & Spoofing Identitas (ADR 0014)**:
  - Endpoint `POST /customer/support` dilarang membaca atau mempercayai `userId`, `email`, atau `displayName` dari JSON body klien. Identitas pengirim tiket pengaduan **WAJIB** diekstrak mutlak dari sesi server `sid` (`session.user.id`, `session.user.email`, `session.user.displayName`).
- [ ] **Preservasi Penegakan Sesi Tunggal (`A019`) & Rate Limiting Terpusat (`A008`)**:
  - Penyesuaian template email dan SMTP tidak boleh mengubah atau melonggarkan batas pengiriman OTP (3x per 30 menit via `RateLimitConfig.otpRequest`), batas kesalahan OTP (3x salah via `RateLimitConfig.otpValidation` mengunci kode `A004`), batas tiket bantuan (5x per 30 menit per user via `RateLimitConfig.supportRequest`), maupun aturan penolakan multi-sesi aktif `ALREADY_LOGGED_IN` (`A019`, HTTP 409).
- [ ] **Prinsip Port & Adapter Independence (ADR 0012)**:
  - Kontrak use-case dan core domain di `packages/core/src/ports/email.ts` tidak boleh terikat langsung ke Hostinger atau Nodemailer. Perubahan implementasi teknis hanya terisolasi di dalam adapter `apps/api/src/mail/smtp.ts`.

## Known Pitfalls

- **Potensi Kesalahan 1: Preheader Hilang atau Bocor Snippet yang Tidak Diinginkan**
  - *Deskripsi*: Menghapus trik `font-size: 1px` dan `color: #0d0f14` jika tidak dilakukan secara cermat dapat menyebabkan preheader gagal disembunyikan pada klien email web/desktop, atau sebaliknya preview di inbox menampilkan teks footer ("Email ini dikirim secara otomatis...") alih-alih ringkasan preheader.
  - *Cara Menghindari*: Gunakan pembungkus div tersembunyi yang valid secara standar CSS email:
    `<div style="display: none; max-height: 0px; overflow: hidden; mso-hide: all;">${preheader}</div>`
    Hindari properti `font-size: 1px; line-height: 1px; color: #0d0f14;` maupun `opacity: 0;`.
- **Potensi Kesalahan 2: Karakter Ilegal atau Tanda Baca Rusak pada Display Name Header `From`**
  - *Deskripsi*: Jika email pengguna adalah `john.doe+test@gmail.com` dan dipotong menjadi `john.doe+test`, karakter khusus tertentu atau tanda kutip dapat merusak parsing RFC 5322 header `From` bila tidak disanitasi.
  - *Cara Menghindari*: Terapkan `sanitizeHeaderToken` secara ketat pada string nama tampilan, pastikan tanda kutip ganda dan karakter `@` dibersihkan, serta sediakan fallback aman (misal `"Pelanggan SatuLabs"` jika hasil pembersihan string kosong).
- **Potensi Kesalahan 3: Port 465 Hang / Timeout Akibat Flag `secure: false`**
  - *Deskripsi*: Port 465 pada Hostinger adalah port SSL/TLS langsung (SMTPS). Jika opsi `secure` disetel `false` (yang lazim untuk STARTTLS port 587), koneksi ke `smtp.hostinger.com:465` akan mengalami *socket hang up* atau *connection timeout*, mengakibatkan error `503 EMAIL_UNAVAILABLE` (`A005`).
  - *Cara Menghindari*: Pastikan logika `smtpSecure()` di `apps/api/src/mail/smtp.ts` membaca `SMTP_SECURE` dengan benar dan otomatis bernilai `true` apabila `SMTP_PORT` bernilai 465.
- **Potensi Kesalahan 4: Unit Test Regresi Gagal karena Assertion Nilai Lama di `smtp.test.ts`**
  - *Deskripsi*: File `apps/api/src/mail/smtp.test.ts` baris 57 masih memverifikasi `assert.ok(html.includes("font-size: 1px"))` dan baris 120 masih memverifikasi `assert.equal(sentOptions.from, '"customer@gmail.com via SatuLabs" <noreply@satulabs.id>')`. Jika kode diubah tanpa memperbarui tes, test suite `pnpm test` akan gagal.
  - *Cara Menghindari*: Spesialis BE dan QA wajib memperbarui assertion `smtp.test.ts` untuk memverifikasi ketiadaan `font-size: 1px`, ketiadaan warna kontras rendah pada preheader, dan kepatuhan Display Name yang bersih dari karakter `@`.

## Skenario Wajib Diuji QA

1. **Skenario Positif (Happy Path — Deliverabilitas & Verifikasi Header Bebas Trigger Spam)**:
   - *Langkah*:
     1. Jalankan unit test `apps/api/src/mail/smtp.test.ts` menggunakan runner `tsx --test`.
     2. Verifikasi keluaran HTML dari `renderEmailLayout`:
        - Memastikan **TIDAK ADA** deklarasi CSS `font-size: 1px` maupun warna tersembunyi `color: #0d0f14`.
        - Memastikan preheader tetap ada di dalam HTML dengan penataan `display: none; max-height: 0px; overflow: hidden; mso-hide: all;`.
     3. Panggil `mailer.sendSupportEmail` dengan data pengguna `userEmail: "pelanggan@gmail.com"` dan `displayName: "Ahmad Dahlan"`.
        - Periksa header `from`: Harus berupa `"Ahmad Dahlan via SatuLabs" <noreply@satulabs.id>`.
        - Periksa header `replyTo`: Harus berupa `"pelanggan@gmail.com"`.
     4. Panggil `mailer.sendSupportEmail` dengan data pengguna tanpa `displayName` (`displayName: ""` atau `undefined`) dan `userEmail: "budi.santoso@yahoo.com"`.
        - Periksa header `from`: Harus berupa `"budi.santoso via SatuLabs" <noreply@satulabs.id>` (karakter `@` dan domain `yahoo.com` tidak muncul di Display Name).
        - Periksa header `replyTo`: Harus berupa `"budi.santoso@yahoo.com"`.
   - *Ekspektasi*: Seluruh pengujian lolos 100%, header `From` tidak mengandung karakter `@` pada Display Name, dan preheader HTML bersih dari skor spam `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`.

2. **Skenario Positif (Konektivitas Transporter Hostinger SMTP 465)**:
   - *Langkah*:
     1. Inisialisasi transporter dengan konfigurasi Hostinger (`SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`).
     2. Verifikasi opsi transporter yang dibentuk: `host: "smtp.hostinger.com"`, `port: 465`, `secure: true`.
     3. Kirim email uji coba (atau verifikasi fungsi `smtpSecure()`).
   - *Ekspektasi*: Transporter terbentuk dengan flag TLS aman (`secure: true`), siap mengeksekusi transmisi ke Hostinger tanpa handshake timeout.

3. **Skenario Negatif & Resilience (SMTP Failure Graceful Handling `A005`)**:
   - *Langkah*:
     1. Simulasikan kegagalan koneksi SMTP (misalnya koneksi ditolak atau timeout oleh upstream relay).
     2. Lakukan request `POST /customer/support`, `POST /customer/login` (yang memicu OTP), atau `POST /auth/password-reset`.
   - *Ekspektasi*: Backend menangani kesalahan SMTP secara aman dan mengembalikan kode respon terpusat HTTP `503 Service Unavailable` dengan kode `A005` (`EMAIL_UNAVAILABLE`), tanpa membocorkan pesan error mentah atau kredensial Hostinger ke respon JSON.

4. **Skenario Regresi Journey Terkait (Anti-IDOR & Single Session Persistence)**:
   - *Langkah*:
     1. Kirim `POST /customer/support` dengan body memuat parameter tiruan `userEmail: "hacker@evil.com"` dan `userId: "korban_id"`.
     2. Verifikasi email yang dikirim oleh sistem ke `support@satulabs.id`.
     3. Verifikasi alur login kredensial, verifikasi email aktivasi akun, dan alur reset sandi.
   - *Ekspektasi*:
     - Email bantuan yang dikirim tetap menggunakan identitas resmi dari sesi pelanggan aktif (`session.user.email` dan `session.user.id`). Field palsu dari body diabaikan secara mutlak.
     - Seluruh alur registrasi, OTP, dan reset sandi tetap beroperasi mulus dengan deliverabilitas yang meningkat.
