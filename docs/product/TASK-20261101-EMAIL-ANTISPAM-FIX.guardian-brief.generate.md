---
doc_type: guardian-brief
template_name: guardian-brief
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
feature: generate
guardian: guardian-generate
status: Pre-Flight Brief
date: 2026-11-01
base_commit: 5c6e501101954fe5fad46a904b857bcca9c2d09f
---

# Guardian Brief: TASK-20261101-EMAIL-ANTISPAM-FIX — Fitur Studio AI, Eksekusi Job & Media Library (Generate)

Tanggal: 2026-11-01 · Guardian: `guardian-generate` · Status: Pre-Flight Brief

## Unit
- **Unit ID**: `TASK-20261101-EMAIL-ANTISPAM-FIX`
- **Judul Permohonan**: Perbaikan Anti-Spam Template Email (Preheader 1px & Kontras Rendah), Sanitasi Display Name Header Support, dan Konfigurasi SMTP Hostinger (Opsi A)
- **Tipe Perubahan**: `perbaikan_bug` | `refaktor`
- **Deskripsi Ringkas**: Pengguna memilih Opsi A untuk menuntaskan isu email transaksional OTP autentikasi dan tiket bantuan pelanggan (*Customer Support*) yang masuk ke folder Spam penyedia email resmi (`@gmail.com`, `@yahoo.com`). Perbaikan mencakup:
  1. Pembersihan template email di `apps/api/src/mail/smtp.ts` dengan menghapus trik preheader berukuran 1px dan warna teks sama dengan background (`#0d0f14`) yang memicu rule spam filter MTA `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`.
  2. Sanitasi header pengirim email bantuan pelanggan (`sendSupportEmail`) agar Display Name tidak memuat alamat email mentah berkarakter `@` (menghapus pemicu `FROM_NAME_HAS_EMAIL`).
  3. Konfigurasi SMTP Hostinger (`smtp.hostinger.com:465`) dengan integritas PTR dan FCrDNS di Yahoo, Google, dan Hostinger internal delivery.
  Sebagai konsumen, domain `generate` berkepentingan terhadap kelancaran pengiriman tiket bantuan pengaduan kendala render/kredit AI (`category: "generate"` — *"Render & Pemotongan Saldo"*) serta kelancaran akses autentikasi pengguna ke Studio AI `/app/generate` tanpa terhalang OTP spam.

## Journey Terdampak
- **Journey Utama**:
  1. **Journey 4: Penanganan Kendala Render & Pengaduan Saldo Generate** (`docs/knowledge/05-generate-library/Journey-Flow.md`, `docs/product/TASK-20261030-CUSTOMER-SUPPORT.prd.md`): Pengguna yang mengalami kendala inferensi visual (job timeout, kegagalan provider, atau debit koin tidak wajar) mengirimkan aduan via `/app/support` memilih topik `generate`.
  2. **Journey Akses Studio Generate (Autentikasi & Sesi Pengguna)**: Pengguna yang hendak mengakses Studio AI `/app/generate` memerlukan pengiriman kode verifikasi OTP login perangkat baru (`A016`) yang bersih dan segera mendarat di inbox utama.
- **Langkah Spesifik**:
  - Pengiriman tiket bantuan pelanggan via `opts.mailer.sendSupportEmail(params)` di `apps/api/src/mail/smtp.ts:249-313` saat pengguna mengirimkan form di `POST /customer/support` (`/api/support`).
  - Pengiriman email OTP via `opts.mailer.sendOtp(email, code)` di `apps/api/src/mail/smtp.ts:141-172`.
- **Dampak Pengalaman Pengguna**:
  - Tiket bantuan kategori `generate` dari pengguna yang menyertakan ID Job pengerjaan AI tiba di email bantuan tim SatuLabs (`support@satulabs.id`) secara andal tanpa ditandai sebagai spam atau ditolak oleh filter MTA.
  - Pengguna Studio AI tidak lagi mengalami kepanikan atau penundaan masuk ke `/app/generate` karena email OTP tersesat di folder spam.
  - Alur utama inferensi AI, antrean BullMQ `generate`, jeda cooldown pasca-sukses, dan galeri media `/app/library` tetap beroperasi 100% normal dan terisolasi dari kegagalan transmisi email.

## Halaman & Endpoint Disentuh (owner/konsumen)
| Tipe | Path / Route | Peran Fitur Ini (Owner / Konsumen) | Detail Modifikasi / Panggilan |
|---|---|---|---|
| Halaman | `/app/support` (`apps/web/app/app/support/page.tsx`) | Konsumen (terkait kategori `generate`) | Antarmuka formulir bantuan pelanggan. Pengguna dapat memilih topik `generate` ("Render & Pemotongan Saldo") dan menuliskan ID Job manual. **Halaman UI tidak dimodifikasi**. |
| Endpoint | `POST /api/support` → `POST /customer/support` | Konsumen (terkait kategori `generate`) | Menerima payload JSON `{ category, message }` (ADR 0016), memanggil `opts.mailer.sendSupportEmail()`. **Kontrak endpoint tidak berubah**. |
| Adapter Port | `apps/api/src/mail/smtp.ts` | Konsumen (`generate`), Owner (`auth`) | 1. Membersihkan markup preheader pada `renderEmailLayout` dari atribut font 1px dan warna teks sama dengan background (`#0d0f14`).<br>2. Menata ulang header `From` pada `sendSupportEmail` agar Display Name tidak mengandung karakter `@` mentah.<br>3. Konfigurasi kredensial dan endpoint SMTP Hostinger (`smtp.hostinger.com:465`). |
| Halaman (Isolasi) | `/app/generate` & `/app/library` | Owner (`guardian-generate`) | **Isolasi Penuh / Tidak Disentuh**. Studio AI dan Galeri Media terpadu tidak boleh mengalami perubahan atau regresi logika. |
| Endpoint (Isolasi) | `POST /jobs`, `GET /customer/models`, `GET /customer/library`, `GET /customer/generated/:id/events` | Owner (`guardian-generate`) | **Isolasi Penuh / Tidak Disentuh**. Seluruh endpoint pengerjaan inferensi, katalog model abstrak, dan SSE streaming tetap berjalan independen. |

## Invariant Wajib Dijaga
- [ ] **Isolasi Penuh Antrean BullMQ `generate` dari Pengiriman Email (`Capabilities-And-Boundaries.md:57-58`)**:
  Pengiriman email transaksi OTP dan pengaduan support melalui `EmailPort` (`apps/api/src/mail/smtp.ts`) sama sekali dilarang disusupkan ke dalam antrean inferensi visual BullMQ `generate` (`apps/worker/src/index.ts`). Worker inferensi AI hanya didedikasikan untuk tugas T2I, I2I, T2V, I2V, Inpainting, dan Upscale.
- [ ] **Kerahasiaan Mutlak Nama Model & Vendor Upstream (`AGENTS.md:104`, `Capabilities-And-Boundaries.md:39-40`)**:
  Perubahan sanitasi header, subjek, maupun isi layout email dilarang keras memunculkan atau membocorkan nama vendor model upstream (seperti OpenAI, Flux, Fal, Siray, Wan, Seedance, ByteDance, Alibaba) pada pesan atau header yang dapat dilihat publik/klien.
- [ ] **Preservasi Batas 1 Job Aktif (HTTP 409 `B001`), Cooldown Sukses, dan Bebas Cooldown saat Gagal (`Capabilities-And-Boundaries.md:21, 24, 43-44`)**:
  Modifikasi deliverabilitas email tidak boleh menyentuh aturan konkurensi batas 1 job aktif (`JOB_IN_PROGRESS`), siklus mutasi kredit koin (hold/capture/release), maupun manipulasi kolom `user.nextGenerateAt`. Inferensi gagal tetap wajib bebas dari penalti cooldown.
- [ ] **Preservasi Label Kategori Dukungan Generate (`SUPPORT_CATEGORY_LABELS`)**:
  Konstanta label kategori `generate: "Render & Pemotongan Saldo"` pada `apps/api/src/mail/smtp.ts:8` harus tetap dipertahankan tanpa perubahan agar klasifikasi tiket bantuan studio inferensi tetap konsisten.
- [ ] **Prinsip Adapter-Only & Kemandirian Port (ADR 0012)**:
  Penyelarasan SMTP Hostinger dan perbaikan layout HTML dilakukan murni di dalam adapter `apps/api/src/mail/smtp.ts` tanpa mengubah kontrak `EmailPort` di `packages/core/src/ports/email.ts` maupun use-case domain.

## Known Pitfalls
- **Potensi Kesalahan 1: Menghapus Preheader Sepenuhnya Sehingga Snippet Inbox Menampilkan Teks Acak**:
  - *Deskripsi*: Menghapus elemen preheader tanpa pengganti yang bersih akan menyebabkan email client (Gmail/Yahoo/Apple Mail) menarik teks pertama di DOM body (misal: huruf logo "S SatuLabs" atau teks copyright footer) sebagai cuplikan preview email di inbox pengguna.
  - *Cara Menghindari*: Gunakan pola preheader tersembunyi modern yang aman dari rule anti-spam: tag pembungkus dengan `display: none; max-height: 0px; overflow: hidden; mso-hide: all;` TANPA memanipulasi ukuran font menjadi 1px dan TANPA menyamakan warna teks dengan warna latar (`#0d0f14`), atau biarkan peramban membaca paragraf pembuka pesan yang bersih.
- **Potensi Kesalahan 2: Sanitasi Display Name Header Support Merusak Format RFC 5322**:
  - *Deskripsi*: Mengubah `"${cleanUserEmail} via SatuLabs"` secara sembrono (misalnya meninggalkan tanda kutip tidak seimbang, karakter kontrol, atau format `<>` rusak) sehingga MTA Hostinger/Gmail menolak transmisi dengan galat `INVALID_FROM` atau `Syntax error in recipient/sender name`.
  - *Cara Menghindari*: Format Display Name menjadi nama pengirim bersih tanpa karakter `@`, misalnya: `"Bantuan Pengguna via SatuLabs" <${envelopeAddress}>` atau menggunakan nama tampilan yang disanitasi (`sanitizeHeaderToken(params.displayName || "Pelanggan")`), dan pastikan `replyTo` tetap diisi alamat email asli pengguna agar tim bantuan dapat membalas tiket secara langsung.
- **Potensi Kesalahan 3: Blocking Timeout Eksekusi HTTP Sinkron saat Transporter SMTP Lambat**:
  - *Deskripsi*: Koneksi SSL port 465 ke Hostinger yang mengalami latensi atau handshake delay dapat memblokir eksekusi HTTP `POST /customer/support` atau `POST /auth/otp` hingga lebih dari 10 detik.
  - *Cara Menghindari*: Konfigurasikan opsi timeout pada transporter nodemailer (`connectionTimeout: 10_000`, `greetingTimeout: 10_000`, `socketTimeout: 15_000`) dan penanganan error yang memadai agar tidak merusak pengalaman pengguna.

## Skenario Wajib Diuji QA
1. **Skenario Positif (Happy Path — Deliverabilitas Support Kategori `generate` & Email OTP Bebas Spam)**:
   - *Langkah*:
     a) Login sebagai pengguna resmi, buka `/app/support`, pilih kategori `generate` (*Render & Pemotongan Saldo*), sertakan ID Job manual (contoh: `clx123job456`) dan rincian keluhan inferensi, lalu kirimkan.
     b) Periksa raw email yang tiba di mailbox support: pastikan Display Name header `From` tidak mengandung karakter `@` mentah (lolos rule `FROM_NAME_HAS_EMAIL`), `Reply-To` terisi email pelanggan, dan elemen preheader tidak lagi memakai font 1px atau warna teks sama dengan background (lolos rule `HTML_FONT_LOW_CONTRAST` & `HTML_FONT_TINY`).
     c) Simulasikan login dari browser baru untuk memicu tantangan OTP, pastikan email OTP mendarat di Inbox utama (bukan Spam) di akun `@gmail.com` dan `@yahoo.com`.
   - *Ekspektasi*: Seluruh email terkirim sukses, skor spam nol/rendah, dan tiket bantuan terkait kendala render tersampaikan lengkap dengan konteks ID Job.
2. **Skenario Negatif (Simulasi Gangguan Transporter SMTP & Keamanan Header Injection)**:
   - *Langkah*:
     a) Simulasikan kondisi kegagalan koneksi SMTP Hostinger (misal network timeout atau kredensial salah), lalu lakukan pengiriman tiket bantuan.
     b) Kirim tiket bantuan dengan alamat email pengguna yang menyertakan karakter berbahaya (CRLF `\r\n` atau tanda kurung sudut `<>`).
   - *Ekspektasi*:
     a) API Fastify merespons secara aman tanpa unhandled rejection/crash, mencatat log teredaksi, dan mengembalikan kode status galat terstandarisasi.
     b) Fungsi `sanitizeHeaderToken` membersihkan seluruh karakter berbahaya sehingga mencegah celah Email Header Injection.
3. **Skenario Regresi Journey Terkait (Isolasi Mutlak Studio Inferensi, Batas 1 Job Aktif, & Galeri Library)**:
   - *Langkah*:
     a) Submit 1 tugas inferensi visual di `/app/generate` (status `queued`/`running`), lalu submit tugas kedua dari tab lain.
     b) Simulasikan 1 tugas inferensi yang gagal (`failed`), lalu amati pelepasan saldo koin dan status cooldown akun.
     c) Akses galeri karya di `/app/library` dan periksa navigasi paginasi server-side.
   - *Ekspektasi*:
     a) Tugas kedua ditolak dengan HTTP 409 (`B001` `JOB_IN_PROGRESS`).
     b) Pekerjaan gagal memicu pengembalian koin utuh (`releaseJob`) dan akun bebas dari jeda cooldown (`nextGenerateAt` tidak bertambah).
     c) Galeri media `/app/library` berfungsi normal sesuai ADR 0018, membuktikan isolasi total Studio AI dari perubahan deliverabilitas email.
