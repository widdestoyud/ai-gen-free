---
feature: auth
guardian: guardian-auth
doc_type: rca
source_commit: 5c6e501
updated: 2026-11-01
tags: [guardian/auth, doc/rca]
---

# Riwayat RCA & Pitfalls: Autentikasi & Pengguna (Auth)

Dokumen ini mencatat daftar potensi kesalahan teknis (*known pitfalls*), riwayat insiden akar masalah (*Root Cause Analysis*), serta panduan langkah demi langkah (*playbook*) untuk menelusuri kerusakan pada domain Autentikasi & Pengguna (`guardian-auth`).

---

## Known Pitfalls

1. **Login & OTP Redirect Bounce ke Landing Page (`/`)**:
   - *Gejala*: Pengguna yang telah berhasil memasukkan kredensial dan memvalidasi OTP 6 digit terlempar kembali (*bounce*) ke beranda publik `/` alih-alih masuk dan menetap di halaman generator `/app/generate`.
   - *Penyebab*: Server Component Next.js pada `apps/web/app/app/layout.tsx:8-14` mengecek sesi pengguna, dan `apps/web/app/page.tsx:18-21` memanggil `loadCustomerProfile()`. Namun helper `fetchUserApi()` di `apps/web/lib/server-api.ts:44-60` sebelumnya tidak meneruskan forward headers kontekstual (`user-agent`, `x-forwarded-for`, IP klien), sehingga deteksi anti-hijacking `verifySessionBinding` di `packages/core/src/auth/session-security.ts:147-172` menandai request internal server sebagai ancaman pembajakan sesi (*USER_AGENT_MISMATCH* atau *IP_MISMATCH*) dan mengembalikan respon `401 Unauthorized`.
   - *Pencegahan*: Seluruh pemanggilan backend API dari Server Component Next.js wajib menggunakan `getForwardHeaders()` dan meneruskan cookie sesi `sid` secara utuh (`apps/web/lib/server-api.ts:17-42`). Selain itu, fungsi `isAutomatedToolUserAgent` di `packages/core/src/auth/session-security.ts:23-45` mengecualikan runtime internal server-to-server.

2. **Tabrakan Multi-Sesi Aktif & Error `A019` (`ALREADY_LOGGED_IN`)**:
   - *Gejala*: Pengguna atau otomasi pengujian menerima respon HTTP 409 Conflict dengan kode `A019`: *"Akun Anda saat ini sudah dalam keadaan masuk (login). Silakan keluar (logout) terlebih dahulu."*
   - *Penyebab*: Permintaan login baru dikirimkan saat browser klien masih memegang cookie sesi `sid` yang aktif dan valid, memicu pencegahan `ensureNotLoggedIn` di `apps/api/src/auth/service.ts:185-194`.
   - *Pencegahan*: Sebelum mengeksekusi login baru, klien web wajib memanggil `POST /customer/logout` (`apps/api/src/routes/auth.ts:436-479`) atau membersihkan cookie sesi `sid` pada penyimpanan peramban.

3. **Penguncian Permanen Challenge OTP Akibat Kesalahan Input (Error `A004`)**:
   - *Gejala*: Pengguna tidak dapat lagi memasukkan kode OTP dan menerima pesan error status HTTP 429: *"Kode OTP terkunci karena telah 3x salah input. Silakan minta kode baru."*
   - *Penyebab*: Pengguna melakukan salah ketik kode 6 digit sebanyak 3 kali (`RateLimitConfig.otpValidation.maxAttempts`), memicu penutupan challenge (`consumedAt = now()`) di `apps/api/src/auth/service.ts:787-805`.
   - *Pencegahan*: Komponen `OtpModal` di `apps/web/components/otp-modal.tsx:40-90` wajib menampilkan sisa kesempatan percobaan secara eksplisit dan menyediakan tombol kirim ulang setelah masa cooldown 60 detik selesai.

4. **Kerentanan IDOR pada Modifikasi Profil & Kata Sandi**:
   - *Gejala*: Celah keamanan di mana pengguna dapat memanipulasi profil pengguna lain dengan mengirimkan payload JSON berisi `userId` milik korban.
   - *Penyebab*: Controller membaca parameter identitas pengguna dari request body ketimbang sesi terenkripsi.
   - *Pencegahan*: Seluruh endpoint pembaruan data pengguna (`PATCH /customer/profile` & `POST /customer/password-change`) wajib mengabaikan field `userId` dari request body dan mengikat identitas perubahan secara mutlak pada `session.user.id` dari token sesi yang terverifikasi (`apps/api/src/routes/auth.ts:386-402` & `apps/api/src/routes/auth.ts:503-505`).

5. **Benturan Metode Masuk Password vs Google OAuth (`A034`)**:
   - *Gejala*: Pengguna yang sudah mendaftar via kata sandi dan emailnya telah terverifikasi mencoba masuk menggunakan tombol Google, menghasilkan respon `A034` (`AUTH_METHOD_MISMATCH`).
   - *Penyebab*: Kebijakan keamanan melarang pengambilalihan akun email terverifikasi oleh penyedia OAuth pihak ketiga tanpa otentikasi kredensial asal (`apps/api/src/auth/service.ts:974-981`).
   - *Pencegahan*: Tangkap query parameter redirect error Google OAuth pada URL (`apps/web/lib/create-auth.ts:219-223`) dan tampilkan petunjuk pada formulir login agar pengguna masuk menggunakan kata sandi terdaftar.

6. **Email Transaksional Masuk Folder Spam atau Ditolak Provider (Spam Trap Preheader, Display Name Has Email, & Ketiadaan DKIM/PTR)**:
   - *Gejala*: Pengguna tidak menerima kode OTP, email verifikasi aktivasi akun, atau tautan reset kata sandi di Inbox utama (masuk folder SPAM / Junk atau ditolak keras oleh filter Gmail / Yahoo / Microsoft).
   - *Penyebab*: Tiga faktor utama: (1) Preheader email menggunakan manipulasi CSS tersembunyi `font-size: 1px`, `line-height: 1px`, atau warna teks identik background `color: #0d0f14` yang memicu penalti SpamAssassin `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`, atau atribut `opacity: 0`; (2) Header `From` mencantumkan karakter `@` mentah pada Display Name (misal `"customer@gmail.com via SatuLabs"`) yang memicu penalti `FROM_NAME_HAS_EMAIL`; (3) Transporter SMTP tidak terhubung ke relay dengan FCrDNS/PTR valid (`RDNS_NONE`) dan tidak memiliki DKIM alignment.
   - *Pencegahan*:
     - Bersihkan preheader layout dari manipulasi font mini dan warna kontras rendah; gunakan kontainer standar: `<div style="display: none; max-height: 0px; overflow: hidden; mso-hide: all;">` (`apps/api/src/mail/smtp.ts:96-98`).
     - Format Display Name bantuan menggunakan `formatSupportSenderDisplayName` (`apps/api/src/mail/smtp.ts:57-77`) sehingga bebas 100% dari karakter `@` (`"${sanitizedDisplayName} via SatuLabs"` atau prefix username `"${usernamePrefix} via SatuLabs"`), menjaga `Reply-To` terisi email asli pengguna (`apps/api/src/mail/smtp.ts:294-296, 349`).
     - Gunakan relay resmi Hostinger port 465 SSL/TLS (`smtp.hostinger.com:465`) dengan deteksi deterministik `smtpSecure()` dan timeout guard (`apps/api/src/mail/smtp.ts:34-39, 168-177`).
     - Wajib mengaktifkan penandatanganan DKIM 2048-bit via `resolveDkimConfig` (`apps/api/src/mail/smtp.ts:145-158`) dan mempublikasikan DNS TXT record pada selector `mail._domainkey.satulabs.id` (`docs/ops/DNS-CONFIGURATION-GUIDE.md:52-84`).
     - Wajib mendaftarkan reverse DNS PTR IP server transmisi ke hostname valid serta memperbarui SPF TXT record (`docs/ops/DNS-CONFIGURATION-GUIDE.md:20-50`).
     - Sematkan selalu header RFC 5322 kanonik: `replyTo: support@satulabs.id` dan `messageId: <auth-${tag}-${Date.now()}-${uuid}@satulabs.id>` pada seluruh pengiriman email autentikasi (`apps/api/src/mail/smtp.ts:160-162, 178-180, 208-209, 246-247, 282-283`).
     - Verifikasi keselarasan DNS secara berkala menggunakan skrip diagnostik `scripts/verify-email-dns.mts` (`scripts/verify-email-dns.mts:1-229`).

7. **Kegagalan DMARC Alignment & Header Spoofing pada Tiket Bantuan (`POST /customer/support`)**:
   - *Gejala*: Email pengaduan pelanggan yang dikirim dari `/app/support` ke `support@satulabs.id` ditolak keras oleh server penerima (*bounce*) atau masuk karantina akibat gagal verifikasi DMARC (`p=reject`), atau diberi bendera penipuan pengirim (`FROM_NAME_HAS_EMAIL`).
   - *Penyebab*: Header `From` menyertakan alamat email pelanggan pihak ketiga atau mencantumkan karakter `@` di Display Name (misal `From: "customer@gmail.com via SatuLabs" <noreply@satulabs.id>`).
   - *Pencegahan*: Header `From` wajib selalu mempertahankan alamat envelope domain resmi SatuLabs dengan Display Name tersanitasi via `formatSupportSenderDisplayName`: `"${senderDisplayName}" <${envelopeAddress}>` (misal `"Budi Santoso via SatuLabs" <noreply@satulabs.id>` atau `"budi.santoso via SatuLabs" <noreply@satulabs.id>`) yang 100% steril dari karakter `@` (`apps/api/src/mail/smtp.ts:57-77, 294-296`). Alamat email asli pelanggan diletakkan pada header `Reply-To: <cleanUserEmail>` (`apps/api/src/mail/smtp.ts:349`). Dengan demikian, server penerima memverifikasi SPF dan DKIM terhadap domain resmi `satulabs.id` (100% lulus dan selaras), MTA penerima bebas dari peringatan spoofing, sementara staf operasional yang membalas email di `support@satulabs.id` otomatis terarah langsung ke email pelanggan. Seluruh karakter kontrol dan CRLF pada nama/email disanitasi ketat via `sanitizeHeaderToken` dan konten di-*escape* penuh untuk mencegah injeksi HTML (`apps/api/src/mail/smtp.ts:13-15, 25-32`).

---

## Riwayat RCA

Berikut adalah arsip insiden nyata terdokumentasi yang terkait erat dengan domain Autentikasi & Pengguna:

- [[../../rca/RCA-2026-10-09-LOGIN-REDIRECT-BOUNCE.md|RCA: Login & OTP Redirect Bounce ke Landing Page]]
  - *Tanggal Kejadian*: 09 Oktober 2026.
  - *Deskripsi Singkat*: Pengguna yang berhasil memvalidasi kredensial dan OTP mental kembali ke landing page `/` akibat deteksi false-positive session hijacking di `packages/core/src/auth/session-security.ts:23-45` dan ketiadaan forward headers di `apps/web/lib/server-api.ts:44-60`.
  - *Tindakan Perbaikan*: Pembaruan `session-security.ts` untuk membedakan runtime internal fetch vs bot eksternal, penambahan `getForwardHeaders()` pada Next.js Server Components, dan integrasi penanganan cookie `sid` terstandarisasi.
- [[../../rca/RCA-2026-10-09-UNAUTHENTICATED-CHECKOUT-LOGIN-LOOP.md|RCA: Unauthenticated Checkout Login Loop]]
  - *Tanggal Kejadian*: 09 Oktober 2026.
  - *Deskripsi Singkat*: Pengunjung belum terautentikasi yang memilih paket harga di beranda mengalami perulangan modal login tanpa berhasil diarahkan ke checkout.
  - *Tindakan Perbaikan*: Integrasi state referer pada controller `useLogin` (`apps/web/hooks/use-login.ts:107-116`) untuk melanjutkan navigasi ke URL tujuan awal pasca-otentikasi berhasil.

---

## Playbook Telusur

Panduan 4 langkah investigasi sistematis saat terjadi kendala autentikasi atau keluhan sesi:

### Langkah 1: Cek Cookie & Token Sesi pada Peramban Klien
- Periksa keberadaan cookie `sid` (untuk pelanggan) atau `sid_admin` (untuk admin) pada tab Application / Storage di browser Developer Tools.
- Pastikan atribut cookie memiliki flag `HttpOnly: true`, `SameSite: lax`, dan `path: /` (`apps/api/src/routes/auth.ts:25-31`).

### Langkah 2: Analisis Log Respon Endpoint Backend Fastify
- Periksa log Fastify API untuk rute terkait:
  - `/customer/login`: Verifikasi apakah menghasilkan respon sukses `200`, tantangan OTP `requiresOtp: true`, atau penolakan multi-sesi `A019` (`apps/api/src/routes/auth.ts:193-241`).
  - `/auth/otp-validation`: Verifikasi status percobaan `attempts` dan apakah challenge berstatus terkunci `A004` (`apps/api/src/auth/service.ts:787-805`).
  - `/auth/google`: Verifikasi klaim signature JWKS token dari Google IdP (`apps/api/src/auth/service.ts:911-926`).

### Langkah 3: Periksa Status Basis Data PostgreSQL
- Periksa entitas `User` pada `prisma/schema.prisma:75-115`: pastikan nilai `bannedAt` bernilai null dan `emailVerifiedAt` terisi.
- Periksa entitas `OtpChallenge` pada `prisma/schema.prisma:166-177`: pastikan `attempts < 3`, `expiresAt > now()`, dan `consumedAt` bernilai null.
- Periksa entitas `Session` pada `prisma/schema.prisma:152-164`: pastikan `tokenHash` cocok dengan SHA-256 secret dari cookie `sid` dan `expiresAt` masih valid.

### Langkah 4: Uji Pembatasan Laju (Rate Limit) di Redis
- Periksa key Redis untuk pembatasan laju IP atau akun:
  - `ratelimit:login:<email>:<ip>` (`apps/api/src/auth/service.ts:481`)
  - `ratelimit:otp:request:<email>` (`apps/api/src/auth/service.ts:550`)
  - `ratelimit:password-reset:ip:<ip>` (`apps/api/src/auth/service.ts:1636`)
  - `ratelimit:support:user:<userId>` (`apps/api/src/auth/service.ts:1952-1960`)
- Jika key tersebut mencapai batas maksimum dalam jendela waktu aktif, reset atau tunggu hingga TTL kunci berakhir.
