---
doc_type: guardian-brief
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
feature: order
guardian: guardian-order
updated: 2026-11-01
---

# Guardian Brief: TASK-20261101-EMAIL-ANTISPAM-FIX — Fitur Katalog Paket & Pembayaran (Order)

Tanggal: 2026-11-01 · Guardian: `guardian-order` · Status: Pre-Flight Brief

## Unit
- **Unit ID**: `TASK-20261101-EMAIL-ANTISPAM-FIX`
- **Judul Permohonan**: Perbaikan Anti-Spam Template Email & Sanitasi Header Pengirim (`apps/api/src/mail/smtp.ts`) serta Konfigurasi SMTP Hostinger
- **Tipe Perubahan**: `perbaikan_bug`
- **Deskripsi Ringkas**: Pengguna memilih Opsi A untuk menuntaskan isu email One-Time Password (OTP) dan bantuan pelanggan (Customer Support) yang teridentifikasi masuk ke folder Spam/Junk mail (termasuk pada Yahoo Mail, Google Workspace, dan Hostinger internal delivery). Permasalahan ini dipicu oleh:
  1. Pembersihan trik preheader tersembunyi berukuran font 1px dengan warna teks serupa background (`#0d0f14`) pada fungsi `renderEmailLayout` di `apps/api/src/mail/smtp.ts` yang memicu skor penalti filter anti-spam `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`.
  2. Sanitasi header pengirim email bantuan pelanggan (`sendSupportEmail`) agar Display Name tidak memuat alamat email mentah berkarakter `@` (contoh sebelumnya: `"${cleanUserEmail} via SatuLabs" <noreply@satulabs.id>`) yang memicu aturan filter spam `FROM_NAME_HAS_EMAIL`.
  3. Konfigurasi transporter SMTP Hostinger (`smtp.hostinger.com:465`) dengan mode direct SSL/TLS (`secure: true`) untuk menjamin integritas catatan PTR dan FCrDNS (Forward-Confirmed Reverse DNS) pada Yahoo, Google, dan internal delivery Hostinger.

## Journey Terdampak
- **Journey Utama**: Seluruh alur utama Journey 1 sampai 5 pada `docs/knowledge/03-order/Journey-Flow.md` (Pembelian Paket Koin Online, Pembayaran Transfer Manual via Unggah Bukti, Penanganan Transaksi Gagal/Expired, Unauthenticated Checkout Login & Auto-Resume, serta Administrasi Katalog Paket) **TIDAK MENGALAMI PERUBAHAN APAPUN (100% Zero Mutation)**.
- **Langkah Spesifik**: Alur pengiriman tiket pengaduan kendala pembayaran/tagihan melalui formulir bantuan pelanggan `/app/support` (`POST /customer/support`) dengan topik `category: "invoice"` (`SUPPORT_CATEGORY_LABELS.invoice = "Pembayaran & Invoice"`). Email tiket bantuan yang dikirimkan ke `support@satulabs.id` dengan `Reply-To: email_pelanggan` kini lolos filter anti-spam secara bersih.
- **Dampak Pengalaman Pengguna**: Pelanggan yang mengalami kendala transaksi koin (misal: pembayaran online belum terkonfirmasi, tagihan kedaluwarsa, atau pertanyaan seputar bukti transfer manual) kini memiliki kepastian bahwa email keluhan mereka diterima langsung di Inbox tim bantuan SatuLabs tanpa tertelan folder Spam. Selain itu, calon pembeli yang mendaftar atau masuk saat checkout tidak mengalami keterlambatan penerimaan OTP akibat email masuk Spam.

## Halaman & Endpoint Disentuh (owner/konsumen)
| Tipe | Path / Route | Peran Fitur Ini (Owner / Konsumen) | Detail Modifikasi / Panggilan |
|---|---|---|---|
| Halaman | `/app/order` & `/checkout` | Owner (Domain Order) | **Tidak disentuh sama sekali**. Alur pemilihan paket koin, rincian biaya, inisiasi Snap Midtrans, modal QRIS manual, dan auto-resume checkout pasca-login tetap beroperasi normal. |
| Halaman | `/app/support` | Konsumen kontekstual (Owner: `auth`) | **Tidak disentuh**. Formulir bantuan di UI tetap menyediakan kategori `invoice` dengan panduan pengetikan manual kode tagihan `INV-XXXXXXXX`. |
| Endpoint | `POST /api/invoices`, `POST /api/invoices/:id/pay`, `POST /api/invoices/:id/proof`, `GET /payment/methods` | Owner (Domain Order) | **Tidak disentuh sama sekali**. Seluruh kalkulasi nominal server-side via `findPackage(packageId)`, inisiasi sesi gateway, dan validasi berkas bukti transfer (5 MB, MIME terdaftar) tetap terlindungi 100%. |
| Endpoint | `POST /webhooks/midtrans`, `/webhooks/dana`, `/webhooks/xendit`, `/webhooks/doku` | Owner (Domain Order) | **Tidak disentuh sama sekali**. Verifikasi tanda tangan kriptografis (`timingSafeEqual`) dan kunci idempotensi pelunasan `gateway:${invoiceId}` tetap utuh tanpa regresi. |
| Endpoint | `POST /api/support` (`POST /customer/support`) | Konsumen kontekstual (Owner: `auth`) | Backend memproses keluhan topik `invoice` dan meneruskannya ke `EmailPort.sendSupportEmail`. Perubahan hanya terjadi pada format Display Name header `From` dan template HTML di lapisan transport email `apps/api/src/mail/smtp.ts`. |
| Mailer Service | `apps/api/src/mail/smtp.ts` | Shared Port Implementation (`EmailPort`) | Template email dibersihkan dari elemen hidden CSS/1px contrast, Display Name pada header `From` disanitasi dari karakter `@`, dan konfigurasi SMTP Hostinger port 465 divalidasi. |

## Invariant Wajib Dijaga
- [x] **Zero Mutation pada Domain Order & Pembayaran (`Capabilities-And-Boundaries.md`)**:
  Perubahan kode dilarang keras menyentuh tabel `TopupPackage` maupun `Invoice`, dilarang mengubah rute transaksi di `apps/api/src/routes/payment.ts` dan `apps/api/src/routes/wallet.ts`, serta dilarang memodifikasi logika gateway di `apps/api/src/wallet/*`.
- [x] **Isolasi Mutlak State & Finite State Machine (FSM) Invoice**:
  Pengiriman pengaduan pelanggan kategori `invoice` murni merupakan aksi komunikasi email satu arah. Sistem **DILARANG** membaca atau mengubah status FSM invoice (`unpaid`, `awaiting_review`, `paid`, `rejected`, `expired`, `canceled`) secara otomatis dari isi pesan bantuan pelanggan.
- [x] **Preservasi Header `Reply-To` untuk Triage Masalah Pembayaran**:
  Header `Reply-To` pada pengiriman email support topik `invoice` wajib tetap terisi dengan alamat email pelanggan yang diambil mutlak dari sesi server (`session.userId` -> `user.email`). Sanitasi Display Name pada header `From` hanya memformat teks nama (menghapus `@`), bukan menghilangkan fungsionalitas balasan email.
- [x] **Kepatuhan Terhadap Aturan Filter Anti-Spam (`HTML_FONT_LOW_CONTRAST`, `HTML_FONT_TINY`, `FROM_NAME_HAS_EMAIL`)**:
  Template `renderEmailLayout` wajib sepenuhnya menghapus styling preheader berisiko (`font-size: 1px`, `color: #0d0f14` identik dengan latar belakang). Teks pengantar preheader ditata secara aman atau dihilangkan dari trik manipulasi kontras. Display Name pada header `From` tidak boleh lagi menyertakan alamat email mentah berkarakter `@`.
- [x] **Kestabilan Koneksi Transporter SMTP Hostinger (Port 465 SSL/TLS)**:
  Konfigurasi transporter Hostinger wajib memastikan handshake TLS berjalan lancar tanpa menyebabkan blocking I/O atau unhandled timeout yang dapat memperlambat respon HTTP `POST /customer/support` maupun pengiriman OTP saat proses checkout.

## Known Pitfalls
- **Potensi Kesalahan 1: Format Header `From` Merusak Spesifikasi RFC 5322 atau Mengaburkan Identitas Pengirim**:
  - *Deskripsi*: Pembersihan karakter `@` pada Display Name dilakukan dengan regex yang menghasilkan Display Name kosong (`"" <noreply@satulabs.id>`) atau tanda kutip tidak seimbang, sehingga email ditolak oleh server SMTP Hostinger atau tim helpdesk kehilangan konteks pengirim laporan masalah invoice.
  - *Cara Menghindari*: Format Display Name secara eksplisit tanpa karakter `@`, contoh: menggunakan nama alias pelanggan jika tersedia, atau username email yang dipisah sebelum karakter `@` (misal: `"${username} via SatuLabs" <${envelopeAddress}>`), sembari tetap menyertakan header `Reply-To: ${cleanUserEmail}` dan mencantumkan alamat email lengkap pelanggan di dalam tabel isi body email.
- **Potensi Kesalahan 2: Preheader Removal Merusak Tata Letak Visual Template Email**:
  - *Deskripsi*: Penghapusan baris preheader 1px menyebabkan CSS rusak atau margin/padding layout container kartu SatuLabs di klien email mobile menjadi bergeser.
  - *Cara Menghindari*: Hapus murni blok `<div>` tersembunyi yang bermasalah tanpa mengganggu struktur `<table>` utama berlatar `#151821` dan styling inline yang ramah email client.
- **Potensi Kesalahan 3: Regresi Timeout SMTP Mengganggu Alur Checkout Pengunjung Non-Login**:
  - *Deskripsi*: Kesalahan konfigurasi host/port/secure pada transporter Hostinger menyebabkan pengiriman OTP verifikasi email saat proses registrasi/login di `/checkout` mengalami timeout, memutus alur auto-resume checkout paket koin.
  - *Cara Menghindari*: Verifikasi konfigurasi `SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, dan `secure: true` dengan pengaturan connection timeout yang wajar, serta uji tuntas alur kirim OTP verifikasi dan support email.

## Skenario Wajib Diuji QA
1. **Skenario Positif (Happy Path — Pengiriman Bantuan Kategori `invoice` & OTP Bebas Spam)**:
   - *Langkah*:
     1. Login sebagai pelanggan, akses `/app/support`, pilih kategori `invoice`, masukkan pesan berisi rincian tagihan `INV-XXXXXXXX`, lalu kirim pengaduan.
     2. Minta kode OTP login/verifikasi via `POST /auth/otp`.
   - *Ekspektasi*:
     1. API `POST /customer/support` mengembalikan HTTP 200. Email bantuan sampai di inbox `support@satulabs.id` dengan header `From` bebas karakter `@` pada Display Name (lolos aturan `FROM_NAME_HAS_EMAIL`), `Reply-To` terisi email pelanggan yang valid, dan body email tidak memiliki font 1px/warna sama dengan background (lolos aturan `HTML_FONT_LOW_CONTRAST`).
     2. Email OTP terkirim melalui Hostinger SMTP port 465 dan mendarat di folder Inbox (bukan Spam) pada Yahoo Mail dan Gmail.
2. **Skenario Negatif (Edge Case / Sanitasi Header Email Tidak Wajar)**:
   - *Langkah*:
     1. Kirim pengaduan bantuan dari akun pengguna yang memiliki email dengan banyak tanda titik, tanda plus, atau karakter khusus (misal: `user.test+billing.order@domain.co.id`).
     2. Periksa output header `From:` dan `Reply-To:` yang diterima pada transporter.
   - *Ekspektasi*:
     1. Display Name pada header `From` terformat bersih tanpa karakter `@`, tanda kutip ganda RFC 5322 seimbang, dan `Reply-To` tetap memuat alamat email asli pelanggan tanpa merusak parser email client.
3. **Skenario Regresi Journey Terkait (Keutuhan Siklus Order & Pembayaran)**:
   - *Langkah*:
     1. Buka halaman `/checkout` dan `/app/order`, pilih paket koin, dan lakukan pembuatan invoice (`POST /api/invoices`).
     2. Lanjutkan inisiasi pembayaran online gateway (`POST /api/invoices/:id/pay`) atau unggah bukti transfer manual (`POST /api/invoices/:id/proof`).
     3. Kirimkan laporan bantuan `/app/support` untuk nomor invoice tersebut.
   - *Ekspektasi*:
     1. Seluruh endpoint katalog paket, inisiasi invoice, gateway Snap/DANA/Xendit/DOKU, dan upload bukti manual beroperasi normal tanpa ada perubahan kode atau error regresi.
     2. Status invoice tetap bergerak murni mengikuti alur pembayaran (`unpaid` -> `paid` atau `awaiting_review`), tanpa mutasi tidak sah dari pengiriman email bantuan.
