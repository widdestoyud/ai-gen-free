---
feature: auth
guardian: guardian-auth
doc_type: boundaries
source_commit: 5c6e501
updated: 2026-11-01
tags: [guardian/auth, doc/boundaries]
---

# Kapabilitas & Batasan: Autentikasi & Pengguna (Auth)

Dokumen ini mendefinisikan batas kewenangan operasional (*capabilities & boundaries*), invariant arsitektur wajib, keputusan ADR, serta daftar penanganan kode error terstandarisasi untuk domain Autentikasi & Pengguna (`guardian-auth`).

---

## Bisa Dilakukan

Hal-hal yang secara sah menjadi wewenang dan kapabilitas domain Autentikasi & Pengguna:

1. **Pendaftaran Akun dengan Whitelist Domain**:
   - Menerima dan memproses pendaftaran pelanggan baru dengan memvalidasi domain email terpercaya (`@gmail.com`, `@googlemail.com`, `@yahoo.com`, `@ymail.com`) via `packages/core/src/auth/email.ts:43-54`.
   - Menolak pendaftaran dengan domain publik lain atau disposable email dengan kode error `A010` (`packages/core/src/config/responses.config.ts:66-70`).
2. **Penegakan Kekuatan Kata Sandi**:
   - Memvalidasi struktur kata sandi minimal 8 karakter, sekurang-kurangnya memiliki 1 huruf kapital `[A-Z]`, dan sekurang-kurangnya memiliki 1 digit angka `[0-9]` (`packages/core/src/auth/password.ts:18-29`).
   - Melakukan hashing scrypt aman dengan random 16-byte salt (`packages/core/src/auth/password.ts:36-41`).
3. **Verifikasi Email Bertanda Tangan**:
   - Menerbitkan token aktivasi 24 jam bertanda tangan hash kriptografis (`apps/api/src/auth/service.ts:280-295`).
   - Mengaktifkan status verifikasi `emailVerifiedAt` dan menghanguskan token secara atomik (`apps/api/src/auth/service.ts:346-370`).
4. **Deteksi Perangkat & Pengiriman OTP 6-Digit**:
   - Memeriksa apakah `lastDeviceId` berbeda atau login perdana; bila berbeda, menahan pembentukan sesi dan mengirimkan kode OTP 6-digit ke email pengguna (`apps/api/src/auth/service.ts:526-591`).
   - Menerbitkan respon `requiresOtp: true` (A016) untuk membuka `OtpModal` pada antarmuka klien (`packages/core/src/config/responses.config.ts:96-100`).
5. **Penegakan Sesi Tunggal (*Single Session Enforcement*)**:
   - Menggugurkan dan menghapus secara permanen seluruh sesi aktif sebelumnya dari tabel database saat sesi baru dibentuk via `createSingleSession` (`apps/api/src/auth/service.ts:72-103`).
   - Menolak permohonan login baru dengan kode `A019` (HTTP 409) apabila peramban klien terdeteksi masih memegang cookie/token sesi yang masih aktif (`packages/core/src/config/responses.config.ts:111-115` & `apps/api/src/auth/service.ts:185-194`).
6. **Batasan Laju (*Rate Limiting*) Terpusat**:
   - Membatasi permintaan pengiriman OTP maksimal 3 kali dalam jendela 30 menit (`packages/core/src/config/rate-limit.config.ts:31-36`).
   - Mengunci kode tantangan OTP secara permanen jika pengguna salah memasukkan kode sebanyak 3 kali berturut-turut (`packages/core/src/config/rate-limit.config.ts:42-47`).
   - Membatasi permohonan reset sandi per IP maksimal 3 kali per jam (`packages/core/src/config/rate-limit.config.ts:104-110`).
7. **Tata Kelola Reset & Ubah Kata Sandi**:
   - Menolak permohonan reset sandi jika email belum terdaftar (`A018`, HTTP 404) via `packages/core/src/config/responses.config.ts:106-110`.
   - Menolak permohonan reset sandi jika token pending sebelumnya masih aktif dalam jeda 1 jam (`A021`, HTTP 429) via `packages/core/src/config/responses.config.ts:116-121`.
   - Menolak permohonan reset sandi jika pengguna baru saja berhasil mengubah kata sandi dalam masa cooldown 24 jam (`A022`, HTTP 429) via `packages/core/src/config/responses.config.ts:122-126`.
   - Mengizinkan pengguna terautentikasi mengubah sandi akun secara mandiri via `POST /customer/password-change` (`apps/api/src/routes/auth.ts:485-535`).
8. **Proteksi Profil Pengguna Anti-IDOR**:
   - Mengelola pembaruan nama, nomor telepon, KTP, alamat, jenis kelamin, dan preferensi Spicy Mode dengan membaca identitas mutlak dari `session.user.id` (`apps/api/src/routes/auth.ts:386-402`).
9. **Federasi Google OAuth 2.0**:
   - Menerima `idToken` dari callback NextAuth di rute internal `/auth/google` (`apps/api/src/routes/auth.ts:100-157`).
   - Memvalidasi token signature JWKS Google, membuat/menautkan akun `googleSub`, dan menerbitkan sesi tunggal tanpa memerlukan tantangan OTP tambahan (`apps/api/src/auth/service.ts:881-1035`).
10. **Autentikasi Administratif Tanpa OTP**:
    - Menyediakan autentikasi admin via username/password tanpa tantangan OTP (`apps/api/src/routes/admin.ts:112-164`).
    - Menyediakan manajemen direktori pengguna di `/admin/users` dan `/admin/users/[id]` (`apps/api/src/routes/admin.ts:199-258` & `apps/api/src/routes/admin.ts:361-370`).
    - Mengelola akun penguji payment gateway pada panel `/admin/settings` (`apps/api/src/routes/admin.ts:330-359`).
11. **Preservasi State Funnel Lintas Autentikasi (`satulabs:pending_remix`)**:
    - Menjaga integritas data `sessionStorage` pengguna (`satulabs:pending_remix`) saat melalui alur login kredensial, registrasi, OTP tantangan perangkat baru, maupun Google OAuth tanpa menjalankan penghapusan global `sessionStorage.clear()` (`apps/web/hooks/use-login.ts:114, 188`, `apps/web/hooks/use-register.ts:40-60`).
12. **Perlindungan Perimeter Akses Panel Admin Baru**:
    - Menegakkan proteksi HTTP Basic Auth pada edge middleware (`apps/web/middleware.ts:24-56`) dan validasi sesi admin `requireAdmin` (`apps/api/src/routes/admin.ts:112-164`) untuk rute administratif baru `/admin/showcase` dan `/admin/legal`.
13. **Deliverabilitas Email Transaksional & DKIM Signing (RFC 5322)**:
    - Mengonfigurasi transporter SMTP dengan koneksi Hostinger SMTP Port 465 SSL/TLS (`smtp.hostinger.com:465`) via helper deterministik `smtpSecure()` (`apps/api/src/mail/smtp.ts:34-39, 168-177`) dengan batas timeout koneksi (`connectionTimeout: 10000`, `greetingTimeout: 10000`, `socketTimeout: 15000`) dan penandatanganan kriptografis DKIM opsional via `resolveDkimConfig` (`apps/api/src/mail/smtp.ts:145-158`). Jika kredensial `DKIM_DOMAIN_NAME` dan `DKIM_PRIVATE_KEY` disetel, transporter menandatangani email menggunakan selector kanonik (`DKIM_KEY_SELECTOR` default `mail`).
    - Menyertakan header RFC 5322 wajib pada seluruh email autentikasi (OTP masuk, verifikasi aktivasi akun, dan reset sandi), meliputi `replyTo: support@satulabs.id` dan Message-ID unik kanonik `<auth-${tag}-${Date.now()}-${uuid}@satulabs.id>` (`apps/api/src/mail/smtp.ts:160-162, 178-180, 208-209, 246-247, 282-283`).
    - Menyediakan MIME multipart/alternative lengkap dengan alternatif teks polos (`text`) mendampingi template `html` pada setiap pengiriman email transaksional (`apps/api/src/mail/smtp.ts:210-211, 249-250, 285-286`).
14. **Layanan Pengaduan & Bantuan Pelanggan Terautentikasi (`/app/support` & `POST /customer/support`)**:
    - Memproses formulir bantuan pelanggan terautentikasi dengan proteksi mutlak anti-IDOR (`session.user.id`, `session.user.email`) (`apps/api/src/routes/auth.ts:648-691`, `apps/api/src/auth/service.ts:1928-1950`).
    - Menerima 5 pilihan kategori enum (`invoice`, `billing`, `generate`, `account`, `other`) dan batasan panjang pesan antara 10 hingga 2.000 karakter (`packages/core/src/ports/email.ts:1-26`, `apps/web/hooks/use-support.ts:39-65`).
    - Mengirimkan email bantuan ke `process.env.SUPPORT_EMAIL` (`support@satulabs.id`) via `EmailPort.sendSupportEmail` dengan format subjek terstandarisasi `[Bantuan: <Kategori>] - <email>`, header `From: "${senderDisplayName}" <${envelopeAddress}>` via helper sanitasi `formatSupportSenderDisplayName` yang 100% steril dari karakter `@` (`FROM_NAME_HAS_EMAIL` fix), dan `Reply-To: <email>` (`apps/api/src/mail/smtp.ts:57-77, 290-355`).
    - Menerapkan batasan laju atomik via Redis key `ratelimit:support:user:${userId}` maksimal 5x per 30 menit (`packages/core/src/config/rate-limit.config.ts:112-130`, `apps/api/src/auth/service.ts:1952-1960`).
    - Mencatat jejak audit `SUPPORT_REQUEST_SENT` secara *non-blocking* ke `UserActivityLog` (`apps/api/src/auth/service.ts:1984-1992`).

---

## Tidak Boleh Dilakukan

Batasan ketat (*hard boundaries*) yang dilarang dilanggar oleh domain Autentikasi & Pengguna:

1. **Dilarang Menerima Pendaftaran Email di Luar Whitelist Resmi**:
   - Domain `guardian-auth` dilarang mengizinkan pendaftaran dari domain umum di luar `@gmail.com`, `@googlemail.com`, `@yahoo.com`, atau `@ymail.com`, serta dilarang keras meloloskan disposable email provider (`packages/core/src/auth/email.ts:43-54`).
2. **Dilarang Mengizinkan Percobaan Login saat Sesi Masih Aktif**:
   - Pemanggilan `POST /customer/login` atau `POST /auth/otp-validation` tidak boleh menimpa sesi jika request membawa cookie/token sesi yang valid; wajib melempar kode `A019` (HTTP 409) (`packages/core/src/config/responses.config.ts:111-115` & `apps/api/src/auth/service.ts:185-194`).
3. **Dilarang Mengambil Identitas Pengguna dari Body Request (IDOR Hazard)**:
   - Handler pembaruan profil atau ganti kata sandi dilarang membaca parameter `userId` dari request body JSON klien; identitas wajib selalu diekstrak dari cookie sesi `sid` melalui `session.user.id` (`apps/api/src/routes/auth.ts:386-399` & `apps/api/src/routes/auth.ts:503-505`).
4. **Dilarang Membiarkan Brute Force OTP Tanpa Penguncian**:
   - Tantangan OTP tidak boleh dibiarkan menerima percobaan input salah melebihi batas 3 kali; pada kesalahan ke-3, challenge wajib dihanguskan dan dikunci permanen dengan kode `A004` (HTTP 429) (`packages/core/src/config/rate-limit.config.ts:42-47` & `apps/api/src/auth/service.ts:787-805`).
5. **Dilarang Mengabaikan Batasan Jeda Reset Kata Sandi**:
   - Domain dilarang meloloskan permohonan reset kata sandi ganda ketika token sebelumnya masih berstatus pending (< 1 jam) wajib melempar `A021`, atau ketika sandi baru saja diubah dalam 24 jam terakhir wajib melempar `A022` (`packages/core/src/config/rate-limit.config.ts:92-98` & `packages/core/src/auth/password-reset.ts:43-55`).
6. **Dilarang Mengekspos Rute `/auth/google` ke Publik Klien**:
   - Endpoint backend `/auth/google` adalah jalur tertutup *server-to-server* yang dilindungi secret internal; proxy BFF dilarang meneruskan request klien publik ke endpoint ini (`apps/web/app/api/[...path]/route.ts:32-35` & `apps/api/src/routes/auth.ts:117-128`).
7. **Dilarang Melakukan Bypass Basic Auth pada Akses Administrator**:
   - Setiap rute `/admin` dan `/api/admin` wajib memverifikasi header HTTP Basic Auth pada layer edge middleware sebelum diizinkan menyentuh Next.js page atau backend Fastify (`apps/web/middleware.ts:24-56`).
8. **Dilarang Menggunakan Trik CSS Spam Trap pada Preheader Email**:
   - Template email dilarang menggunakan atribut persembunyian `opacity: 0`, teks ukuran mini `font-size: 1px; line-height: 1px;`, maupun manipulasi warna teks kontras rendah `color: #0d0f14` yang identik dengan warna latar belakang yang memicu penalti skor spam filter (SpamAssassin `HTML_FONT_LOW_CONTRAST`, `HTML_FONT_TINY`); preheader wajib disembunyikan menggunakan kontainer CSS klien email modern yang bersih (`display: none; max-height: 0px; overflow: hidden; mso-hide: all;`) (`apps/api/src/mail/smtp.ts:96-98`).
9. **Dilarang Membaca Parameter Identitas dari Body Klien atau Menerima Payload via Query String (ADR 0014, ADR 0016)**:
   - Endpoint `POST /customer/support` dilarang mempercayai klaim `userId`, `email`, atau `displayName` dari JSON body klien; seluruh identitas wajib diekstrak dari sesi server `sid`. Pengiriman payload aksi via query string dengan body kosong dilarang dan wajib ditolak dengan HTTP 400 `E002` (`apps/api/src/routes/auth.ts:659-678`).
10. **Dilarang Mengurangi Kuota Rate Limit pada Permintaan yang Gagal Validasi Input**:
   - Validasi struktur kategori dan panjang pesan (10–2.000 karakter) dijalankan terlebih dahulu sebelum memeriksa kuota Redis `RateLimitConfig.supportRequest`, sehingga permintaan tidak valid (HTTP 400 `E002`) tidak menghanguskan kuota pengiriman tiket pelanggan (`apps/api/src/routes/auth.ts:668-678`).

---

## Invariant & ADR

Keputusan arsitektur dan invariant domain yang wajib dipertahankan:

1. **Sesi Tunggal Absolut (*Single Active Session*)**:
   - Satu pengguna hanya boleh memiliki satu sesi aktif pada satu waktu per peran (`user` atau `admin`). Setiap sesi baru dibuat dengan transaksi database atomik yang mengunci baris pengguna (`SELECT ... FOR UPDATE`) dan menghapus seluruh sesi lama (`apps/api/src/auth/service.ts:81-91`).
2. **ADR 0012: NextAuth sebagai Pembungkus Sesi Saja**:
   - NextAuth v5 di sisi Next.js tidak mengelola penyimpanan sesi database mandiri; NextAuth murni membungkus token `sid` yang diterbitkan oleh Fastify API ke dalam token JWT cookie (`apps/web/lib/create-auth.ts:248-261`).
3. **Kerahasiaan Hash Kriptografi Password**:
   - Kata sandi selalu di-hash dua kali: pra-hash SHA-256 pada peramban klien sebelum transmisi jaringan (`apps/web/lib/crypto.ts:1-25`), lalu di-hash menggunakan algoritma scrypt dengan garam acak 16-byte di backend (`packages/core/src/auth/password.ts:36-41`).
4. **Verifikasi Perangkat (*Device Fingerprint Binding*)**:
   - Device identifier (`deviceId`) dihitung dari kombinasi User-Agent dan IP klien (`apps/api/src/auth/service.ts:512-516`). Perubahan device identifier wajib memicu verifikasi OTP email demi keamanan akun (`apps/api/src/auth/service.ts:526-548`).
5. **Perimeter Basic Auth Tahan Timing Side-Channel**:
   - Pengecekan username dan password Basic Auth pada edge middleware menggunakan pembanding konstan-waktu XOR accumulator (`safeCompare`) untuk mencegah serangan timing side-channel (`apps/web/middleware.ts:9-19`).
6. **Kepatuhan Deliverabilitas, Anti-Spam Heuristics, & FCrDNS/DKIM Alignment**:
   - Transmisi email autentikasi wajib mematuhi standar FCrDNS (Forward-Confirmed reverse DNS) via relay resmi Hostinger port 465 SSL/TLS (`smtp.hostinger.com:465`), keselarasan SPF (`v=spf1 ip4:... ~all`), peniadaan penalti SpamAssassin (`HTML_FONT_LOW_CONTRAST`, `HTML_FONT_TINY`, `FROM_NAME_HAS_EMAIL`), dan DKIM alignment dengan domain pengirim `@satulabs.id` (`apps/api/src/mail/smtp.ts:34-39, 57-77, 96-98, 168-177`, `docs/ops/DNS-CONFIGURATION-GUIDE.md:1-118`).
   - Penanganan konfigurasi DKIM transporter dirancang fail-safe dan graceful: ketiadaan kunci privat DKIM di lingkungan lokal/pengujian tidak boleh memicu runtime exception atau melempar kode error `A005` (`EMAIL_UNAVAILABLE`) (`apps/api/src/mail/smtp.ts:145-158, 168-177`).

---

## Kode Error

Daftar kode error resmi domain Autentikasi & Pengguna sesuai `packages/core/src/config/responses.config.ts:21-157` dan `packages/core/src/config/rate-limit.config.ts:18-111`:

| Kode Error | HTTP Status | Nama Simbolik | Pesan Error Terpusat & Kondisi Pemicu | Bukti File:Baris |
|---|---|---|---|---|
| `A001` | 400 | `INVALID_EMAIL` | Format email tidak valid | `packages/core/src/config/responses.config.ts:22-25` |
| `A002` | 400 | `OTP_INVALID` | Kode OTP salah (sisa percobaan Nx) | `packages/core/src/config/responses.config.ts:26-30` |
| `A003` | 400 | `OTP_EXPIRED` | Kode OTP telah kedaluwarsa (> 10-15 menit) | `packages/core/src/config/responses.config.ts:31-35` |
| `A004` | 429 | `OTP_LOCKED` | Kode OTP terkunci karena telah 3x salah input berturut-turut | `packages/core/src/config/responses.config.ts:36-40` |
| `A005` | 503 | `EMAIL_UNAVAILABLE` | Layanan email sedang tidak tersedia (SMTP / transporter error) | `packages/core/src/config/responses.config.ts:46-50` |
| `A006` | 401 | `UNAUTHENTICATED` | Sesi tidak valid atau telah berakhir. Silakan masuk kembali | `packages/core/src/config/responses.config.ts:51-55` |
| `A007` | 403 | `FORBIDDEN` | Akses ditolak atau akun dinonaktifkan (`bannedAt` aktif) | `packages/core/src/config/responses.config.ts:56-60` |
| `A008` | 429 | `RATE_LIMITED` | Terlalu banyak permintaan. Melewati batas pengiriman OTP (3x/30 min), tiket bantuan (5x/30 min), atau reset sandi | `packages/core/src/config/responses.config.ts:61-65`, `packages/core/src/config/rate-limit.config.ts:31-36, 112-130` & `apps/api/src/auth/service.ts:1952-1960` |
| `A010` | 400 | `INVALID_EMAIL_DOMAIN` | Pendaftaran hanya diperbolehkan menggunakan email resmi @gmail.com, @yahoo.com, atau @ymail.com | `packages/core/src/config/responses.config.ts:66-70` & `packages/core/src/auth/email.ts:43-54` |
| `A011` | 400 | `WEAK_PASSWORD` | Kata sandi minimal 8 karakter dan harus mengandung setidaknya 1 huruf kapital dan 1 angka | `packages/core/src/config/responses.config.ts:71-75` & `packages/core/src/auth/password.ts:18-29` |
| `A012` | 401 | `INVALID_CREDENTIALS` | Kata sandi yang Anda masukkan salah | `packages/core/src/config/responses.config.ts:76-80` |
| `A013` | 403 | `EMAIL_NOT_VERIFIED` | Email belum diverifikasi melalui tautan aktivasi email | `packages/core/src/config/responses.config.ts:81-85` |
| `A014` | 409 | `EMAIL_ALREADY_REGISTERED` | Email ini sudah terdaftar dan diverifikasi sebelumnya | `packages/core/src/config/responses.config.ts:86-90` |
| `A015` | 400 | `VERIFICATION_TOKEN_INVALID`| Tautan atau token verifikasi email tidak valid atau sudah kedaluwarsa | `packages/core/src/config/responses.config.ts:91-95` |
| `A016` | 200 | `NEW_DEVICE_OTP_REQUIRED` | Informasi bahwa OTP dibutuhkan untuk login dari perangkat baru | `packages/core/src/config/responses.config.ts:96-100` |
| `A017` | 400 | `PROFILE_INVALID` | Data profil yang dimasukkan tidak valid | `packages/core/src/config/responses.config.ts:101-105` |
| `A018` | 404 | `EMAIL_NOT_FOUND` | Email belum terdaftar pada basis data saat permohonan reset sandi | `packages/core/src/config/responses.config.ts:106-110` & `apps/api/src/auth/service.ts:142-152` |
| `A019` | 409 | `ALREADY_LOGGED_IN` | Akun Anda saat ini sudah dalam keadaan masuk (login). Silakan keluar (logout) terlebih dahulu | `packages/core/src/config/responses.config.ts:111-115` & `apps/api/src/auth/service.ts:185-194` |
| `A020` | 429 | `OTP_ACTIVE_EXISTING` | Kode OTP sebelumnya masih berlaku. Harap periksa email Anda | `packages/core/src/config/responses.config.ts:41-45` |
| `A021` | 429 | `PASSWORD_RESET_PENDING` | Permintaan reset kata sandi masih berlaku (jeda pending 1 jam) | `packages/core/src/config/responses.config.ts:116-121` & `packages/core/src/config/rate-limit.config.ts:92` |
| `A022` | 429 | `PASSWORD_RESET_COOLDOWN`| Reset kata sandi baru saja berhasil. Silakan coba lagi setelah 24 jam | `packages/core/src/config/responses.config.ts:122-126` & `packages/core/src/config/rate-limit.config.ts:98` |
| `A023` | 400 | `PASSWORD_RESET_TOKEN_INVALID` | Tautan reset tidak valid atau sudah kedaluwarsa | `packages/core/src/config/responses.config.ts:127-131` |
| `A034` | 409 | `AUTH_METHOD_MISMATCH` | Akun kamu sudah terdaftar, silakan masuk menggunakan metode lain | `packages/core/src/config/responses.config.ts:152-156` & `apps/api/src/auth/service.ts:974-981` |
| `E002` | 400 | `SUPPORT_INVALID_PAYLOAD` | Kategori bantuan tidak valid atau panjang pesan harus antara 10 hingga 2.000 karakter | `packages/core/src/config/responses.config.ts:157-161` & `apps/api/src/routes/auth.ts:668-678` |
