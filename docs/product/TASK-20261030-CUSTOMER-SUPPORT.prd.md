---
doc_type: prd
unit_id: TASK-20261030-CUSTOMER-SUPPORT
title: Halaman & Kanal Bantuan / Pengaduan Pelanggan (/app/support & POST /customer/support)
domains:
  - home
  - auth
  - order
  - billing
  - generate
status: Draft (Waiting Human Gate 1)
base_commit: eae82a680dc2fcff1df76836e1b11269878a8766
date: 2026-10-30
---

# PRD: Halaman & Kanal Bantuan / Pengaduan Pelanggan (`TASK-20261030-CUSTOMER-SUPPORT`)

## 1. Perilaku Produk yang Terlihat Pengguna (*User-Visible Behavior*)

### 1.1. Ringkasan Nilai Pengguna
Pelanggan SatuLabs yang telah masuk (*logged-in*) membutuhkan saluran resmi di dalam aplikasi untuk mengirimkan pertanyaan, keluhan pembayaran/tagihan (seperti nomor invoice yang sudah dibayar namun saldo Sparks belum masuk), kendala proses render AI & pemotongan saldo (menyertakan ID Job secara manual), maupun kendala akun dan keamanan lainnya.

Fitur ini dirancang sebagai **formulir pengaduan satu arah yang terintegrasi langsung dengan email** (`support@satulabs.id`) tanpa mewajibkan pelanggan mengetik alamat email mereka sendiri. Identitas pengirim (`userId`, `email`, `displayName`) diambil secara mutlak dari sesi server terautentikasi (`session.userId`) sehingga bebas dari salah ketik maupun celah penyamaran identitas (*IDOR / Email Spoofing*). Ketika tim operasional SatuLabs membalas email yang masuk di `support@satulabs.id`, balasan otomatis mengarah ke alamat email pelanggan melalui header `Reply-To`.

### 1.2. Titik Masuk Navigasi & Tampilan Halaman (`/app/support`)
1. **Pintu Masuk Sidebar (`AppWorkspace`)**:
   - Di dalam menu dropdown kartu akun pengguna di kiri bawah sidebar (`apps/web/components/app-workspace.tsx`), terdapat item menu baru **Bantuan & Pengaduan** (`id`) / **Help & Support** (`en`) yang mengarah ke `/app/support`.
   - Item menu ini ditempatkan **tepat di bawah** menu akordeon **Bahasa / Language** (setelah opsi pilihan `Indonesia (ID)` dan `English (EN)`) dan **tepat di atas** garis pemisah (`Menu.Divider`) tombol **Keluar / Log Out**.
   - Pada tampilan perangkat seluler (*mobile*), mengetuk item menu ini otomatis menutup drawer navigasi (`close()`).
2. **Halaman Bantuan (`/app/support`)**:
   - Berada di bawah proteksi sesi pelanggan terautentikasi (`/app/*`). Pengguna yang belum login dan mengakses `/app/support` secara langsung akan diarahkan kembali ke halaman utama (`/`).
   - Menampilkan informasi identitas akun aktif secara *read-only* (atau menginformasikan bahwa balasan tim dukungan akan dikirimkan ke alamat email akun pelanggan yang sedang login).
   - Menyediakan **1 komponen `Select` Kategori Topik** (5 pilihan kategori) dan **1 komponen `Textarea` Pesan Pengaduan** (minimal 10 karakter, maksimal 2.000 karakter setelah di-*trim*), beserta penghitung karakter atau petunjuk batas panjang karakter dan tombol kirim.
   - Saat kategori dipilih atau diubah, teks petunjuk (*placeholder*) pada kolom pesan otomatis berubah secara dinamis sesuai kategori dan bahasa aktif (`id` / `en`) untuk memandu pelanggan menyertakan detail penting (seperti Nomor Invoice `INV-XXXXXXXX` atau ID Job) secara manual.
   - Setelah pesan berhasil dikirim, pengguna melihat notifikasi/umpan balik sukses yang menjelaskan bahwa laporan telah diterima dengan nomor referensi transaksi (`transaction_id`) dan tindak lanjut akan dikirimkan melalui email pelanggan.

### 1.3. Matriks 5 Kategori Topik, Subjek Email, & Placeholder Dinamis (`id` & `en`)

Seluruh opsi kategori wajib menggunakan salah satu dari 5 kode enum berikut: `invoice`, `billing`, `generate`, `account`, `other`. Teks UI dan placeholder **dilarang keras** mengekspos nama model atau provider AI upstream (seperti Siray, Fal.ai, OpenAI, Flux, Seedance, Wan, Qwen, ByteDance, Alibaba).

| Kode Kategori (`category`) | Label UI (ID) | Label UI (EN) | Format Subjek Email ke `support@satulabs.id` | Placeholder Dinamis (ID) | Placeholder Dinamis (EN) |
|---|---|---|---|---|---|
| `invoice` | Pembayaran & Invoice | Payment & Invoice | `[Bantuan: Pembayaran & Invoice] - <email_pelanggan>` | *"Tuliskan detail kendala pembayaran Anda dan sertakan Nomor Invoice secara manual (contoh: Invoice INV-594DDBBF sudah dibayar namun Sparks belum masuk)..."* | *"Describe your payment issue in detail and include your Invoice Number manually (e.g., Invoice INV-594DDBBF has been paid but Sparks have not been credited)..."* |
| `billing` | Tagihan & Saldo Sparks | Billing & Sparks Balance | `[Bantuan: Tagihan & Billing] - <email_pelanggan>` | *"Tuliskan detail kendala terkait saldo atau riwayat mutasi Sparks pada akun Anda..."* | *"Describe the issue regarding your Sparks balance or ledger history in detail..."* |
| `generate` | Render AI & Pemotongan Saldo | AI Render & Balance Deduction | `[Bantuan: Render & Pemotongan Saldo] - <email_pelanggan>` | *"Tuliskan kendala proses render dan sertakan ID Job secara manual jika ada (contoh: Job ID cmt... gagal atau memotong Sparks tidak sesuai)..."* | *"Describe your generation issue and include the Job ID manually if applicable (e.g., Job ID cmt... failed or deducted Sparks unexpectedly)..."* |
| `account` | Akun & Keamanan | Account & Security | `[Bantuan: Akun & Keamanan] - <email_pelanggan>` | *"Tuliskan kendala terkait akses akun, pengaturan profil, OTP, atau keamanan akun Anda..."* | *"Describe the issue regarding your account access, profile settings, OTP, or account security..."* |
| `other` | Pertanyaan & Masukan Lainnya | Other Inquiries & Feedback | `[Bantuan: Lainnya] - <email_pelanggan>` | *"Tuliskan pertanyaan, saran, atau kendala lain yang Anda alami di platform SatuLabs..."* | *"Write any questions, feedback, or other issues you experienced on the SatuLabs platform..."* |

### 1.4. Aturan Pengiriman Email, Rate Limit, & Observabilitas
1. **Pengiriman Email (`EmailPort`)**:
   - Tujuan (`To`): `process.env.SUPPORT_EMAIL` (fallback default: `support@satulabs.id`).
   - Pengirim (`From`): `"<email_pelanggan> via SatuLabs" <noreply@satulabs.id>` (menggunakan alamat domain resmi dari `SMTP_FROM` agar lulus verifikasi SPF, DKIM, dan DMARC alignment, dengan nama tampilan yang sudah dibersihkan dari karakter kontrol/kutipan).
   - Balasan (`Reply-To`): `<email_pelanggan>` (diambil mutlak dari sesi server).
   - Isi Email: `multipart/alternative` (versi `text` polos dan `html` terstruktur menggunakan layout email SatuLabs) yang mencantumkan metadata pengguna (`User ID`, `Email`, `Nama Tampilan`, `Kategori`, `Waktu Kirim UTC`) serta isi pesan keluhan yang telah di-*escape* penuh dari injeksi HTML (`&`, `<`, `>`, `"`, `'`).
2. **Pembatasan Laju (*Rate Limiting*)**:
   - Maksimal **5 pengiriman pesan bantuan per 30 menit (1.800 detik)** untuk setiap `userId` (`RateLimitConfig`).
   - Permintaan yang gagal validasi input dasar (HTTP 400) **tidak** memotong kuota rate limit pengguna.
   - Permintaan ke-6 dalam jendela 30 menit ditolak dengan HTTP `429 Too Many Requests` (`A008` `RATE_LIMITED`) sebelum menyentuh server SMTP.
3. **Observabilitas & Riwayat Aktivitas Admin**:
   - Setiap pengiriman bantuan yang berhasil dikirim melalui SMTP dicatat secara *non-blocking* ke `UserActivityLog` dengan `action: "SUPPORT_REQUEST_SENT"` beserta metadata (`category`, `messageLength`).
   - Aktivitas `SUPPORT_REQUEST_SENT` tampil dengan label dan warna badge yang rapi pada tabel riwayat aktivitas pengguna di panel Admin (`/admin/users/[id]`).

---

## 2. User Stories & Kriteria Penerimaan (*Acceptance Criteria*)

### US-1: Akses Halaman Bantuan dari Menu Akun Sidebar & Dukungan Dwibahasa (`id` / `en`)
**Sebagai** pelanggan terautentikasi,  
**Saya ingin** membuka halaman Bantuan & Pengaduan langsung dari menu akun di kiri bawah sidebar dalam Bahasa Indonesia maupun Bahasa Inggris,  
**Agar** saya dapat menemukan saluran pengaduan resmi dengan cepat dari halaman workspace mana pun (`/app/generate`, `/app/library`, `/app/order`, `/app/billing`, `/app/profile`).

- **AC-1.1 (Penempatan Menu Sidebar & Drawer Mobile)**:
  - **Given** pelanggan telah login dan berada di dalam area workspace (`/app/*`),
  - **When** pelanggan membuka menu kartu akun di bagian bawah sidebar (`AppWorkspace`),
  - **Then** item menu **Bantuan & Pengaduan** (`id`) / **Help & Support** (`en`) tampil tepat di bawah item menu **Bahasa / Language** (baik saat sub-menu pilihan bahasa sedang tertutup maupun terbuka) dan di atas divider tombol **Keluar / Log Out**, serta menutup drawer navigasi otomatis saat diklik pada layar mobile.
- **AC-1.2 (Peralihan Bahasa & Placeholder Dinamis)**:
  - **Given** pelanggan berada di halaman `/app/support`,
  - **When** pelanggan mengganti bahasa aplikasi antara `Indonesia (ID)` dan `English (EN)` atau mengganti pilihan pada dropdown Kategori Topik (`invoice`, `billing`, `generate`, `account`, `other`),
  - **Then** judul halaman, label form, teks tombol, serta *placeholder* pada kolom pesan langsung menyesuaikan bahasa aktif dan kategori yang dipilih sesuai Matriks Bagian 1.3 tanpa merusak kamus i18n halaman lain dan tanpa menyebut nama model/vendor AI upstream.
- **AC-1.3 (Proteksi Rute Tanpa Sesi)**:
  - **Given** pengguna belum login (tidak memiliki sesi aktif),
  - **When** pengguna mencoba mengakses URL `/app/support` secara langsung di browser,
  - **Then** sistem menolak akses dan mengarahkan (*redirect*) pengguna kembali ke halaman utama (`/`).

### US-2: Pengiriman Pengaduan Pelanggan Berdasarkan Kategori Topik
**Sebagai** pelanggan terautentikasi yang mengalami kendala pembayaran, saldo Sparks, proses render AI, atau akun,  
**Saya ingin** mengirim pesan pengaduan dengan memilih kategori topik dan menuliskan detail kendala (seperti nomor invoice atau ID job) secara manual tanpa harus mengetik alamat email saya,  
**Agar** tim dukungan SatuLabs menerima laporan saya lengkap dengan identitas akun yang valid dan dapat membalas langsung ke email saya.

- **AC-2.1 (Happy Path Pengiriman Bantuan & Deliverabilitas Email)**:
  - **Given** pelanggan terautentikasi berada di `/app/support`, memilih salah satu dari 5 kategori (`invoice`, `billing`, `generate`, `account`, atau `other`), dan mengetik pesan antara 10 hingga 2.000 karakter (setelah `trim()`),
  - **When** pelanggan menekan tombol kirim (`POST /api/support` $\rightarrow$ `POST /customer/support` dengan JSON body `{ category, message }`),
  - **Then**:
    1. Endpoint mengembalikan respons sukses HTTP `200 OK` beserta `transaction_id` dan pesan konfirmasi.
    2. Sistem mengirim email ke `support@satulabs.id` (atau `SUPPORT_EMAIL`) dengan subjek persis mengikuti matriks kategori (`[Bantuan: ...] - <email_pelanggan>`), header `From: "<email_pelanggan> via SatuLabs" <noreply@satulabs.id>`, dan header `Reply-To: <email_pelanggan>`.
    3. Isi pesan pelanggan dikosongkan kembali pada form UI dan menampilkan pemberitahuan bahwa balasan akan dikirimkan ke email pelanggan.
- **AC-2.2 (Isolasi Mutlak Finansial, Invoice, & Antrean Job)**:
  - **Given** pelanggan memiliki invoice berstatus `unpaid`, saldo Sparks aktif (`available` / `held`), atau job render yang sedang berjalan (`queued` / `running`),
  - **When** pelanggan mengirim pengaduan kategori `invoice`, `billing`, atau `generate` yang menyebutkan kode `INV-XXXXXXXX` atau ID Job di dalam pesan,
  - **Then** pengiriman bantuan tersebut sama sekali **tidak** mengubah status `Invoice`, **tidak** memutasi `Wallet` / `LedgerEntry` (tidak ada auto-refund atau auto-release hold), **tidak** mengubah status `Job` atau antrean BullMQ `generate`, **tidak** mengubah `nextGenerateAt` (cooldown), dan **tidak** memutus koneksi SSE `/api/invoices/events` di `AppWorkspace`.

### US-3: Keamanan Anti-IDOR, Validasi Payload, & Pembatasan Laju (*Rate Limit*)
**Sebagai** pengelola platform SatuLabs,  
**Saya ingin** memastikan endpoint bantuan hanya menggunakan identitas sesi server, menolak input tidak valid atau injeksi HTML, serta membatasi frekuensi pengiriman maksimal 5 kali per 30 menit per pengguna,  
**Agar** kanal email dukungan bebas dari penyamaran identitas (*spoofing*), serangan XSS/Header Injection, dan banjir spam SMTP.

- **AC-3.1 (Pencegahan Mutlak IDOR & Email Spoofing — ADR 0014)**:
  - **Given** pelanggan A (`userA@gmail.com`) yang sedang login mengirimkan request `POST /api/support` dengan menyisipkan field tambahan seperti `{ "category": "account", "message": "Laporan valid minimal sepuluh karakter", "email": "korban@gmail.com", "userId": "cuid-korban", "displayName": "Admin Palsu" }`,
  - **When** backend memproses request tersebut,
  - **Then** backend mengabaikan seluruh klaim identitas dari body/query klien dan tetap mengambil `userId`, `email` (`userA@gmail.com`), serta `displayName` mutlak dari sesi server terverifikasi.
- **AC-3.2 (Penolakan Sesi Tidak Valid, Dicabut, atau Akun Diblokir)**:
  - **Given** pengguna mengirim request `POST /api/support` tanpa cookie sesi, dengan sesi yang telah kedaluwarsa, sesi yang telah dicabut karena login di perangkat kedua (*single session enforcement*), atau akun berstatus diblokir (`bannedAt != null`),
  - **When** request diterima oleh server,
  - **Then** server menolak request dengan HTTP `401 Unauthorized` (`A006` `UNAUTHENTICATED`) dan tidak mengirim email apa pun.
- **AC-3.3 (Validasi Payload & Larangan Query String — ADR 0016)**:
  - **Given** pelanggan mengirim `POST /api/support` dengan `category` di luar 5 nilai enum resmi, atau `message` setelah `trim()` kurang dari 10 karakter / lebih dari 2.000 karakter, atau mengirim payload melalui query string (`?category=invoice&message=...`) dengan JSON body kosong,
  - **When** server memvalidasi request,
  - **Then** server menolak request dengan HTTP `400 Bad Request` (`E002` / kode validasi) **tanpa** mengurangi jatah kuota rate limit pengguna.
- **AC-3.4 (Sanitasi HTML & Header Email)**:
  - **Given** pelanggan menyertakan tag HTML/script berbahaya seperti `<script>alert(1)</script><img src=x onerror=alert(1)>` di dalam `message` atau memiliki karakter kutipan/baris baru pada nama tampilan,
  - **When** email bantuan dirender dan dikirim ke `support@satulabs.id`,
  - **Then** seluruh karakter khusus HTML di dalam body email telah di-*escape* menjadi entitas aman (`&lt;script&gt;...`) dan header `From` bersih dari karakter baris baru (`\r`, `\n`) maupun tanda kutip ganda yang merusak struktur RFC 5322.
- **AC-3.5 (Rate Limit 5x per 30 Menit & Penanganan Kegagalan SMTP)**:
  - **Given** seorang pelanggan telah berhasil mengirim 5 pesan bantuan dalam kurun waktu 30 menit terakhir,
  - **When** pelanggan tersebut mengirim pesan bantuan ke-6 sebelum jendela 30 menit berakhir,
  - **Then** server menolak request ke-6 dengan HTTP `429 Too Many Requests` (`A008` `RATE_LIMITED`) sesuai konfigurasi terpusat di `packages/core/src/config/rate-limit.config.ts`. Apabila pada pengiriman ke-1 s.d. ke-5 layanan SMTP sedang gagal/down, server mengembalikan HTTP `503 Service Unavailable` (`A005` `EMAIL_UNAVAILABLE`).

### US-4: Pencatatan Jejak Aktivitas Pengaduan untuk Admin (`UserActivityLog`)
**Sebagai** administrator SatuLabs,  
**Saya ingin** melihat catatan waktu dan kategori ketika seorang pengguna mengirimkan tiket bantuan pada halaman detail pengguna (`/admin/users/[id]`),  
**Agar** tim operasional dapat memverifikasi riwayat pengaduan pelanggan secara transparan saat menangani komplain.

- **AC-4.1 (Pencatatan Non-Blocking & Tampilan Tabel Aktivitas Admin)**:
  - **Given** pelanggan berhasil mengirim pesan bantuan (`POST /customer/support` mengembalikan HTTP 200),
  - **When** admin membuka tab/tabel riwayat aktivitas pengguna tersebut di `/admin/users/[id]` (`GET /api/admin/users/:id/activities`),
  - **Then** tercatat entri aktivitas baru dengan `action: "SUPPORT_REQUEST_SENT"` beserta metadata kategori topik dan panjang pesan yang tampil dengan badge dan label terformat rapi. Jika terjadi kegagalan tulis pada tabel `UserActivityLog`, kegagalan tersebut bersifat *non-blocking* dan tidak menggagalkan respons HTTP 200 pengiriman email bantuan kepada pelanggan.

---

## 3. Batasan Ruang Lingkup (*Out of Scope*)

Fitur dan hal-hal berikut **secara eksplisit berada di luar ruang lingkup** (`Out of Scope`) unit kerja `TASK-20261030-CUSTOMER-SUPPORT`:

1. **Tidak Ada Dropdown Referensi Otomatis dari Database**: Halaman `/app/support` tidak memanggil endpoint daftar invoice (`GET /api/invoices`), daftar mutasi ledger (`GET /api/wallet/ledger`), maupun daftar job (`GET /api/jobs` / `GET /api/library`) untuk menampilkan pilihan referensi otomatis. Pelanggan mengetikkan sendiri Nomor Invoice atau ID Job di dalam kolom pesan sesuai petunjuk *placeholder*.
2. **Tidak Ada Sistem Tiket / Chat Dua Arah di Database atau Panel Admin**: Tidak ada pembuatan tabel baru di `prisma/schema.prisma` (*zero schema change*), tidak ada halaman riwayat percakapan tiket di `/app/support`, dan tidak ada menu inbox balasan tiket di `/admin`. Seluruh komunikasi lanjutan dilakukan melalui email (`support@satulabs.id` $\leftrightarrow$ email pelanggan).
3. **Tidak Ada Fitur Unggah Lampiran Berkas (*File Attachment*)**: Formulir `/app/support` hanya menerima teks pesan (`10–2.000` karakter) dan tidak menyediakan input unggah gambar/dokumen. Unggah bukti transfer pembayaran manual tetap dilakukan melalui halaman `/app/order` (`POST /invoices/:id/proof`).
4. **Tidak Ada Mutasi Otomatis terhadap Dompet, Tagihan, atau Job AI**: Pengiriman laporan pada kategori apa pun tidak memicu pembatalan invoice otomatis, pengembalian poin (*auto-refund* / *auto-release*), ataupun penghentian job render AI.
5. **Tidak Ada Formulir Bantuan Publik Tanpa Login**: Endpoint dan halaman bantuan ini dikhususkan bagi pelanggan terautentikasi (`/app/support`).
6. **Batasan Hukum & Etika Platform**: **Face swap of real people is out of scope unless a new ADR exists** (sesuai `AGENTS.md` dan `docs/catatan-risiko-hukum-platform.md`).

---

## 4. Pemeriksaan QA yang Wajib Lulus (*QA Checks That Must Pass*)

Bagian ini menyatukan kriteria penerimaan produk beserta **seluruh butir skenario pengujian dari kelima Guardian Brief terdampak (`home`, `auth`, `order`, `billing`, `generate`)** yang wajib diverifikasi dan dinyatakan lulus oleh `sdlc-qa` (fail-closed):

### 4.1. Skenario Wajib dari `guardian-home` (Home, i18n, Email Layout, & Telemetry)
1. **Skenario Positif (Happy Path — Pengiriman Bantuan & Observabilitas)**:
   - *Langkah*: Login sebagai pelanggan terverifikasi, buka menu akun di kiri bawah sidebar, klik menu **Bantuan / Pengaduan** (di bawah menu Bahasa) untuk menuju `/app/support`. Pilih masing-masing dari 5 kategori (`invoice`, `billing`, `generate`, `account`, `other`), pastikan placeholder berubah dinamis sesuai kategori, isi pesan 10–2.000 karakter, lalu kirim.
   - *Ekspektasi*:
     - Endpoint `POST /api/support` (`POST /customer/support`) mengembalikan HTTP 200 dengan `transaction_id`.
     - Email terkirim ke `support@satulabs.id` (atau nilai `SUPPORT_EMAIL`) dengan subjek persis sesuai matriks kategori (`[Bantuan: ...] - <email_pelanggan>`), header `From: "<email_pelanggan> via SatuLabs" <noreply@satulabs.id>`, header `Reply-To: <email_pelanggan>`, serta body `text` dan `html` yang telah di-escape dengan aman.
     - Entri baru tercatat di `UserActivityLog` dengan `action = "SUPPORT_REQUEST_SENT"` dan tampil pada `GET /api/admin/users/:id/activities`.
2. **Skenario Negatif (Validasi Input, Rate Limit 5x/30m, & Anti-IDOR)**:
   - *Langkah*:
     1. Kirim request `POST /customer/support` tanpa sesi login.
     2. Kirim request dengan `category` tidak valid atau `message` kurang dari 10 karakter / lebih dari 2.000 karakter.
     3. Kirim 5 request valid berturut-turut, lalu kirim request ke-6 dalam jendela 30 menit yang sama.
     4. Kirim request dengan menyisipkan payload `{ email: "spoof@gmail.com", userId: "other-id", category: "other", message: "<script>alert(1)</script> pesan valid" }`.
   - *Ekspektasi*:
     - Tanpa sesi login ditolak dengan HTTP 401 (`A001` / `A006`).
     - Kategori tidak valid atau panjang pesan di luar 10–2.000 karakter ditolak dengan HTTP 400 (`E002` / kode validasi).
     - Request ke-6 dalam 30 menit ditolak dengan HTTP 429 sesuai konfigurasi di `packages/core/src/config/rate-limit.config.ts`.
     - Identitas pengirim tetap menggunakan email sesi asli (bukan `spoof@gmail.com`), dan tag `<script>` di dalam body email ter-escape menjadi `&lt;script&gt;` tanpa eksekusi HTML mentah.
3. **Skenario Regresi Journey Terkait (i18n, Sidebar Navigation, & Non-Blocking Activity Log)**:
   - *Langkah*:
     1. Ubah bahasa di menu sidebar antara `Indonesia (ID)` dan `English (EN)`, lalu periksa label menu sidebar serta seluruh teks/placeholder pada `/app/support`.
     2. Simulasikan kegagalan tulis pada `prisma.userActivityLog.create` saat mengirim form support.
   - *Ekspektasi*:
     - Seluruh teks pada `/app/support` dan menu sidebar berubah sesuai bahasa aktif (`id` / `en`) tanpa merusak kunci i18n halaman lain.
     - Kegagalan pencatatan `UserActivityLog` ditangkap secara aman oleh `recordUserActivity` tanpa menyebabkan endpoint `POST /customer/support` gagal (tetap HTTP 200 selama email terkirim).

### 4.2. Skenario Wajib dari `guardian-auth` (Autentikasi, Single Session, Anti-IDOR, & Rate Limit)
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

### 4.3. Skenario Wajib dari `guardian-order` (Isolasi Invoice, Checkout, & Payment Gateway)
1. **Skenario Positif (Happy Path — Pengaduan Kategori `invoice`)**:
   - *Langkah*: Login sebagai pelanggan aktif, buka menu akun bawah di sidebar (di bawah menu Bahasa) → klik menu menuju `/app/support`. Pilih kategori `invoice` (pastikan placeholder dinamis mencontohkan pengetikan nomor invoice seperti `INV-594DDBBF`), isi pesan keluhan beserta nomor invoice manual, lalu kirim.
   - *Ekspektasi*: Request `POST /api/support` → `POST /customer/support` mengembalikan HTTP 200/201, email terkirim ke `support@satulabs.id` dengan subjek `[Bantuan: Pembayaran & Invoice] - <email_pelanggan>`, header `From: "<email_pelanggan> via SatuLabs" <noreply@satulabs.id>`, `Reply-To: <email_pelanggan>`, dan aktivitas `SUPPORT_REQUEST_SENT` tercatat di `UserActivityLog`.
2. **Skenario Negatif (Edge Case / Rate Limit / Auth & IDOR Protection)**:
   - *Langkah*:
     1. Kirim `POST /customer/support` tanpa cookie sesi login, atau kirim payload berisi `{ category: "invoice", message: "...", email: "spoof@gmail.com", userId: "other-user" }`.
     2. Kirim request `POST /customer/support` sebanyak 6 kali berturut-turut dalam waktu kurang dari 30 menit oleh user yang sama.
     3. Kirim kategori di luar whitelist (`invoice`, `billing`, `generate`, `account`, `other`) atau pesan kosong.
   - *Ekspektasi*:
     1. Tanpa sesi ditolak dengan HTTP 401; jika login, field `email`/`userId` di body diabaikan dan tetap menggunakan email sesi server.
     2. Request ke-6 ditolak oleh rate limiter (batas maksimal 5x per 30 menit per user sesuai `rate-limit.config.ts`).
     3. Kategori tidak valid atau pesan kosong ditolak dengan HTTP 400 (`E002` / `VALIDATION_ERROR`).
3. **Skenario Regresi Journey Terkait (Isolasi Domain Order & Pembayaran)**:
   - *Langkah*:
     1. Buat invoice baru di `/app/order` (`POST /api/invoices` dengan `{ packageId }`), lalu kirim pengaduan kategori `invoice` di `/app/support` yang menyebutkan kode `INV-XXXXXXXX` invoice tersebut.
     2. Periksa status invoice di database dan di `/app/order`, lanjutkan pembayaran gateway (`POST /api/invoices/:id/pay`) atau unggah bukti manual (`POST /api/invoices/:id/proof`), serta verifikasi unauthenticated checkout di `/checkout`.
   - *Ekspektasi*:
     1. Pengiriman tiket support sama sekali tidak mengubah status invoice (`unpaid`), `amountIdr`, `points`, maupun `gatewayExpiredAt`.
     2. Alur pembuatan invoice server-side, pembayaran gateway, verifikasi signature webhook, unggah bukti transfer manual, dan auto-resume checkout pasca-login di `/checkout` tetap berfungsi normal tanpa regresi.

### 4.4. Skenario Wajib dari `guardian-billing` (Zero-Touch Financial Shield, Saldo Sparks, & SSE)
1. **Skenario Positif (Integritas Saldo & Navigasi `/app/support` di `AppWorkspace`)**:
   - *Langkah*: Login sebagai pelanggan yang memiliki saldo koin aktif (`available > 0`), perhatikan angka Sparks pada kartu akun di bawah sidebar (`app-workspace.tsx`), klik kartu akun, pastikan item menu Bantuan/Support muncul tepat di bawah menu Bahasa, klik menuju `/app/support`, pilih kategori `billing` (`Tagihan & Billing`) atau `generate` (`Render & Pemotongan Saldo`), isi pesan keluhan, dan kirim (`POST /api/support`).
   - *Ekspektasi*: Permintaan berhasil (`200 OK`), email terkirim ke `support@satulabs.id` dengan subjek `[Bantuan: Tagihan & Billing] - <email_pelanggan>`, aktivitas `SUPPORT_REQUEST_SENT` tercatat di `UserActivityLog`, dan saldo koin pengguna (`GET /customer/coin` / `wallet.available` & `wallet.held`) serta daftar `LedgerEntry` tetap **identik sebelum dan sesudah** pengiriman form (zero mutation).
2. **Skenario Negatif (Pencegahan Manipulasi Payload & Rate Limit 5x / 30 Menit)**:
   - *Langkah*: Kirim request `POST /api/support` dengan menyisipkan field tambahan berbahaya pada body JSON seperti `{ "category": "billing", "message": "Tolong refund 500 poin", "userId": "user-lain", "amount": 500, "points": 500, "invoiceId": "inv-123" }`, serta kirim lebih dari 5 kali berturut-turut dalam 30 menit.
   - *Ekspektasi*: Backend mengabaikan field di luar kontrak (`userId`, `amount`, `points`, `invoiceId`), mengambil identitas mutlak dari `session.userId` (bebas IDOR sesuai ADR 0014), tidak menyentuh `Wallet`/`LedgerEntry`, dan menolak request ke-6 dengan HTTP 429 sesuai konfigurasi `rate-limit.config.ts`.
3. **Skenario Regresi Journey Terkait (Kelangsungan SSE `/api/invoices/events` & Tanpa Polling)**:
   - *Langkah*: Buka halaman `/app/support`, buka tab Network di DevTools browser, amati koneksi `EventSource` ke `/api/invoices/events` dan request ke `/api/wallet`. Sementara pengguna berada di halaman `/app/support`, lakukan persetujuan invoice (`POST /admin/invoices/:id/approve`) atau penyesuaian saldo (`POST /admin/topup/poin/:userId`) dari sesi admin.
   - *Ekspektasi*: Koneksi SSE `/api/invoices/events` tetap terbuka stabil (tidak terputus saat navigasi ke `/app/support`), tidak ada polling berulang (`setInterval` / `refetchInterval`) ke `/api/wallet`, dan saat event SSE `invoice_updated` masuk, angka Sparks di kartu bawah sidebar `app-workspace.tsx` langsung ter-update secara realtime (*event-driven*).

### 4.5. Skenario Wajib dari `guardian-generate` (Isolasi Studio AI, Antrean Worker, & Kerahasiaan Model Upstream)
1. **Skenario Positif (Happy Path — Pengiriman Bantuan Kategori `generate` & Navigasi Sidebar)**:
   - *Langkah*: Login sebagai pelanggan, buka sidebar bawah di `/app/generate`, klik menu akun → pastikan item **Bantuan / Support** tampil tepat di bawah menu **Bahasa / Language** (baik saat sub-menu bahasa tertutup maupun terbuka). Klik item tersebut untuk menuju `/app/support`, pilih kategori `generate` (*Render & Pemotongan Saldo*), amati perubahan placeholder dinamis (dalam Bahasa Indonesia & Inggris), ketik pesan bantuan yang memuat ID Job manual, lalu kirim.
   - *Ekspektasi*: Permintaan `POST /api/support` → `POST /customer/support` berhasil (HTTP 200/201), email terkirim via `EmailPort` ke `support@satulabs.id` dengan subjek `[Bantuan: Render & Pemotongan Saldo] - <email_pelanggan>`, header `From: "<email_pelanggan> via SatuLabs" <noreply@satulabs.id>`, `Reply-To: <email_pelanggan>`, aktivitas `SUPPORT_REQUEST_SENT` tercatat di `UserActivityLog`, dan tidak ada nama model/provider upstream di seluruh DOM maupun jaringan.
2. **Skenario Negatif (Rate Limit, Validasi Input, & Anti-IDOR)**:
   - *Langkah*:
     a) Kirim request `POST /api/support` sebanyak 6 kali berturut-turut dalam 30 menit oleh akun yang sama.
     b) Kirim payload dengan `category` tidak valid, pesan kosong, atau menyisipkan field `email`/`userId` milik pengguna lain di JSON body maupun query string (`?category=generate&message=test`).
   - *Ekspektasi*:
     a) Request ke-1 s.d. ke-5 berhasil; request ke-6 ditolak dengan HTTP 429 sesuai konfigurasi di `rate-limit.config.ts`.
     b) Payload tidak valid ditolak HTTP 400 (`E002`); field `email`/`userId` dari body diabaikan sepenuhnya karena identitas diambil mutlak dari `session.userId` (ADR 0014); pengiriman via query string ditolak (ADR 0016).
3. **Skenario Regresi Journey Terkait (Inferensi Studio AI, Batas 1 Job Aktif 409, Tanpa Cooldown Gagal, & Navigasi `?jobId=`)**:
   - *Langkah*:
     a) Submit 1 job inferensi di `/app/generate` (status `queued`/`running`), coba submit job kedua dari tab kedua → pastikan tetap ditolak HTTP 409 (`B001` `JOB_IN_PROGRESS`).
     b) Saat job sedang `running`, navigasi ke `/app/support` lewat menu sidebar untuk mengirim pesan kategori `generate`, lalu kembali ke `/app/generate` (atau melalui redirect `/app/generate?jobId=<id>` dari `/app/library`).
     c) Simulasikan 1 job inferensi gagal (`failed`) → pastikan poin yang di-hold dilepas (`releaseJob`) dan akun tidak terkena cooldown (`nextGenerateAt` tidak bertambah).
   - *Ekspektasi*: Penambahan fitur `/app/support` dan perubahan pada `app-workspace.tsx` sama sekali tidak mengganggu antrean worker `generate`, koneksi SSE progres job, sinkronisasi cache URL `?jobId=`, aturan tanpa cooldown saat job gagal, maupun isolasi katalog model abstrak.

---

## 5. Metadata Tiket & Pelabelan GitHub (*GitHub Issue Title & Labels*)

- **Usulan Judul Issue GitHub**:  
  `[po] feat(support): halaman bantuan pelanggan (/app/support) & pengiriman email pengaduan terautentikasi (POST /customer/support)`
- **Labels**:  
  `po`, `milestone:M5`
