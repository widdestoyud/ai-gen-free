---
doc_type: guardian-brief
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
guardian: guardian-home
date: 2026-11-01
status: Pre-Flight Brief
---

# Guardian Brief: TASK-20261101-EMAIL-ANTISPAM-FIX — Fitur Home & Telemetry

Tanggal: 2026-11-01 · Guardian: guardian-home · Status: Pre-Flight Brief

## Unit
- **Unit ID**: TASK-20261101-EMAIL-ANTISPAM-FIX
- **Judul Permohonan**: Eliminasi Pemicu Filter SPAM Template Email Transaksional & Header Bantuan Pelanggan serta Konfigurasi SMTP Hostinger
- **Tipe Perubahan**: `perbaikan_bug` | `refaktor`
- **Deskripsi Ringkas**: Menyelesaikan kendala email One-Time Password (OTP) dan notifikasi tiket bantuan pelanggan (*Customer Support*) yang terklasifikasi sebagai SPAM/Junk oleh penyedia email besar (Google, Yahoo, Hostinger). Perbaikan dilakukan melalui pembersihan trik preheader 1px font berlatar belakang sama di `apps/api/src/mail/smtp.ts`, sanitasi RFC 5322 Display Name pada header pengirim bantuan agar bebas dari karakter `@` (`FROM_NAME_HAS_EMAIL`), serta penyelarasan konfigurasi SMTP Hostinger (`smtp.hostinger.com:465`) dengan integritas PTR, FCrDNS, dan DKIM domain `satulabs.id`.

## Journey Terdampak
- **Journey Utama**: 
  1. Pengalaman Pengunjung Landing Page Menuju Masuk/Daftar (`/` → Modal Masuk/Daftar → Verifikasi Email / OTP Masuk → Kotak Masuk Pengguna).
  2. Pengiriman Tiket Bantuan Pelanggan (`/app/support` → `POST /customer/support` → `apps/api/src/mail/smtp.ts` → Kotak Masuk Support SatuLabs & Pencatatan `UserActivityLog`).
  3. Pengawasan Kesehatan Reputasi Domain & Telemetri Sistem (`apps/telemetry` & log error SMTP).
- **Langkah Spesifik**:
  1. Pengunjung di landing page (`/`) memicu pengiriman OTP saat login/pergantian perangkat baru atau pendaftaran akun baru.
  2. API memanggil `createSmtpMailer().sendOtp` atau `sendVerificationEmail` menggunakan template `renderEmailLayout` di `apps/api/src/mail/smtp.ts`.
  3. Template email kini bebas dari elemen tersembunyi `font-size: 1px` dan `color: #0d0f14` yang memicu penalti filter spam `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`.
  4. Pengguna yang mengajukan keluhan melalui halaman bantuan (`/app/support`) memicu `sendSupportEmail`.
  5. Header pengirim `From` pada email bantuan disanitasi sehingga display name tidak lagi memuat alamat email berkarakter `@` (`FROM_NAME_HAS_EMAIL`), sementara alamat email pengguna diposisikan secara benar pada header `Reply-To`.
  6. Email dikirim melalui koneksi SSL/TLS port 465 Hostinger (`smtp.hostinger.com`) dengan verifikasi identitas domain yang terikat pada PTR/FCrDNS dan DKIM `satulabs.id`.
- **Dampak Pengalaman Pengguna**:
  - Calon pengguna dan pengguna eksisting menerima email OTP dan verifikasi secara instan langsung di **Inbox utama** (tidak tersesat di folder SPAM / Junk).
  - Waktu tunggu dan kebingungan (*user friction / drop-off rate*) pada modal autentikasi beranda tereliminasi.
  - Tiket bantuan pelanggan diterima tim operasional tanpa terblokir filter phishing atau reputasi buruk.
  - Reputasi domain `satulabs.id` terlindungi dari daftar hitam penyedia email (DNSBL/RBL), menjaga otoritas SEO dan rasa aman pengunjung etalase publik.

## Halaman & Endpoint Disentuh (owner/konsumen)
| Tipe | Path / Route | Peran Fitur Ini (Owner / Konsumen) | Detail Modifikasi / Panggilan |
|---|---|---|---|
| Halaman Publik | `/` & `/landing-page` (`apps/web/app/page.tsx`, `apps/web/app/landing-page/page.tsx`) | **Owner** (`guardian-home`) | Menjadi titik kedatangan awal pengguna yang memicu modal autentikasi OTP; URL kanonik `https://satulabs.id` dicantumkan pada footer template email. |
| Halaman Publik | `/terms` & `/privacy` (`apps/web/app/terms/page.tsx`, `apps/web/app/privacy/page.tsx`) | **Owner** (`guardian-home`) | Menyajikan informasi resmi kontak dan kebijakan perlindungan data yang dirujuk dalam komunikasi email transaksional. |
| Halaman Admin | `/admin/audit` (`apps/web/app/admin/audit/page.tsx`) | **Owner** (`guardian-home`) | Memantau jejak audit transaksi sistem dan aktivitas penanganan pengguna secara server-side. |
| Endpoint Admin | `GET /api/admin/users/:id/activities` (`apps/api/src/routes/admin.ts:380-390`) | **Owner** (`guardian-home`) | Membaca riwayat aktivitas pengguna termasuk event pengiriman bantuan (`SUPPORT_REQUEST_SENT`). |
| Endpoint Core API | `POST /api/support` (`/customer/support`) (`apps/api/src/routes/customer.ts`) | **Konsumen** (`guardian-home` memantau `UserActivityLog`) / **Owner**: `auth` | Endpoint penerima tiket bantuan yang memicu pengiriman email `sendSupportEmail` dan pencatatan aktivitas pengguna non-blocking. |
| Modul Transporter API | `apps/api/src/mail/smtp.ts` | **Konsumen** (`guardian-home` menyelaraskan standar deliverabilitas dengan `legal-mailer.ts`) / **Owner**: `auth` | Pembersihan preheader layout, sanitasi header pengirim bantuan, dan penyesuaian transport Hostinger SMTP port 465. |
| Layanan Telemetry | `apps/telemetry/src/index.ts` (Port 5050) | **Owner** (`guardian-home`) | Memantau histori log error koneksi SMTP dan metrik performa pengiriman email sistem. |

## Invariant Wajib Dijaga
- [ ] **Kerahasiaan Nama Model & Provider Upstream (`AGENTS.md:52-57`)**: Template email, subjek, maupun footer pesan dilarang keras memuat nama vendor upstream mentah (`OpenAI`, `Flux`, `Fal.ai`, `Siray`, `Seedance`, dsb.); seluruh komunikasi wajib merepresentasikan brand tunggal SatuLabs.
- [ ] **Pencatatan Aktivitas Bersifat Non-Blocking (`apps/api/src/activity/service.ts:45-48`)**: Pencatatan aktivitas `recordUserActivity` untuk event `SUPPORT_REQUEST_SENT` wajib tetap non-blocking dan aman dalam blok try-catch, sehingga anomali koneksi SMTP atau database log tidak memutus aliran request pengguna.
- [ ] **Keselarasan Standar Deliverabilitas Email Lintas Modul**: Pola anti-spam pada `apps/api/src/mail/smtp.ts` wajib selaras dengan standar deliverabilitas yang sudah diterapkan di `apps/worker/src/legal-mailer.ts` (kepatuhan RFC 5322, ketiadaan font tersembunyi 1px/kontras rendah, DKIM alignment domain `satulabs.id`).
- [ ] **Larangan Menggunakan Karakter `@` pada Friendly Display Name (RFC 5322 Compliance)**: Display Name pada header `From` email bantuan pelanggan tidak boleh memuat format alamat email (misal `"user@gmail.com via SatuLabs"`), melainkan wajib disanitasi menggunakan nama tampilan pengguna atau label kanonik (misal `"Budi Santoso via SatuLabs"` atau `"Bantuan Pengguna via SatuLabs"`), dengan alamat email pemohon tetap disematkan pada header `Reply-To`.
- [ ] **Integritas Link Kanonik dan Identitas Brand**: Seluruh URL pada body dan footer email wajib mengarah ke domain resmi `https://satulabs.id`, tanpa menyertakan redirect tracker mencurigakan yang dapat memicu reputasi spam atau peringatan phishing.

## Known Pitfalls
- **Potensi Kesalahan 1: Menghapus Preheader Secara Ceroboh Hingga Merusak Tampilan Klien Email**:
  - *Deskripsi*: Jika elemen preheader dihapus tanpa alternatif, klien email (Apple Mail, Gmail) akan menarik teks acak pertama di body email (seperti teks copyright atau markup tabel) sebagai teks pratinjau di daftar inbox.
  - *Cara Menghindari*: Pertahankan teks preheader informatif menggunakan kontainer tersembunyi standar email modern (`display: none; max-height: 0px; overflow: hidden; mso-hide: all;`), namun **wajib menghapus** properti jebakan spam `font-size: 1px`, `line-height: 1px`, dan `color: #0d0f14` (warna teks sama persis dengan warna background).
- **Potensi Kesalahan 2: Kegagalan Pengujian Unit Eksisting pada `apps/api/src/mail/smtp.test.ts`**:
  - *Deskripsi*: Berkas tes `apps/api/src/mail/smtp.test.ts:57` secara eksplisit melakukan asersi `assert.ok(html.includes("font-size: 1px"));` dan pada baris 120 memeriksa `assert.equal(sentOptions.from, '"customer@gmail.com via SatuLabs" <noreply@satulabs.id>');`. Jika kode diubah tanpa memperbarui tes tersebut, pipeline CI/CD dan QA test suite akan langsung fail.
  - *Cara Menghindari*: Tim backend (`sdlc-be`) wajib mengoreksi asersi tes unit untuk memverifikasi bahwa `font-size: 1px` dan karakter `@` pada Display Name **tidak lagi ada**, serta memastikan asersi baru menguji sanitasi nama pengirim dengan tepat.
- **Potensi Kesalahan 3: Handshake Timeout / Misleading SSL pada Port 465 Hostinger**:
  - *Deskripsi*: Hostinger mewajibkan direct SSL/TLS untuk port 465. Jika `secure` bernilai `false` (mengharapkan STARTTLS seperti port 587), koneksi akan mengalami hanging timeout hingga request API gagal.
  - *Cara Menghindari*: Pastikan helper `smtpSecure()` di `apps/api/src/mail/smtp.ts:38` otomatis menghasilkan `true` saat `SMTP_PORT=465` atau saat `SMTP_SECURE=true`, dan pastikan timeout koneksi SMTP disetel wajar (misal 10 detik) agar tidak menahan worker/API thread.
- **Potensi Kesalahan 4: Kerentanan Header Injection pada Display Name**:
  - *Deskripsi*: Input nama tampilan pengguna atau email pengguna yang memuat karakter baris baru (`\r`, `\n`) dapat dimanfaatkan penyerang untuk melakukan SMTP Header Injection.
  - *Cara Menghindari*: Pertahankan dan perketat fungsi `sanitizeHeaderToken` untuk membersihkan karakter `\r`, `\n`, `"`, `<`, `>`, dan `\` sebelum digabungkan ke string header pengirim.

## Skenario Wajib Diuji QA
1. **Skenario Positif (Happy Path — Deliverabilitas OTP & Email Support Bebas Flag Spam)**:
   - *Langkah*:
     1. Panggil fungsi `sendOtp("user@gmail.com", "882910")` via `createSmtpMailer`.
     2. Evaluasi properti HTML yang dihasilkan oleh `renderEmailLayout`:
        - Pastikan tidak ada atribut `font-size: 1px` atau `line-height: 1px`.
        - Pastikan tidak ada warna teks `color: #0d0f14` di dalam kontainer yang berada di atas background `#0d0f14` (rasio kontras identik).
     3. Panggil fungsi `sendSupportEmail` dengan data pengguna `{ displayName: "Budi Santoso", userEmail: "budi@gmail.com", category: "invoice", message: "Tolong cek invoice saya" }`.
     4. Periksa header opsi pengiriman email:
        - Header `from` bernilai `"Budi Santoso via SatuLabs" <noreply@satulabs.id>` (tidak mengandung karakter `@` pada bagian nama tampilan).
        - Header `replyTo` bernilai `"budi@gmail.com"`.
        - Header `subject` terformat rapi `[Bantuan: Pembayaran & Invoice] - budi@gmail.com`.
        - Header `messageId` valid berakhiran `@satulabs.id>`.
   - *Ekspektasi*:
     - Seluruh email lolos evaluasi filter SpamAssassin lokal tanpa pemicu `HTML_FONT_LOW_CONTRAST`, `HTML_FONT_TINY`, maupun `FROM_NAME_HAS_EMAIL`.
2. **Skenario Negatif (Edge Case — Pengguna Tanpa Nama Tampilan & Karakter Berbahaya)**:
   - *Langkah*:
     1. Panggil `sendSupportEmail` untuk pengguna tanpa `displayName` (`displayName: undefined` atau `""`) dan email `budi.santoso@yahoo.com`.
     2. Panggil `sendSupportEmail` dengan data yang memuat karakter injeksi header atau script: `displayName: "Hacker\r\nBCC: victim@target.com"`, `userEmail: "hacker<test>@evil.com"`.
   - *Ekspektasi*:
     - Untuk pengguna tanpa nama, Display Name pada header `From` menggunakan fallback aman yang bebas karakter `@` (contoh: `"budi.santoso via SatuLabs"` atau `"Bantuan Pelanggan via SatuLabs"`).
     - Karakter carriage return (`\r`, `\n`) dan tanda kurung siku (`<`, `>`) dibersihkan secara mutlak oleh `sanitizeHeaderToken`, mencegah header injection.
3. **Skenario Regresi Journey Terkait (Observabilitas Telemetri & Non-Blocking Activity Log)**:
   - *Langkah*:
     1. Simulasikan kegagalan pengiriman email bantuan (misal server SMTP sengaja dibuat offline / port tidak terjangkau).
     2. Eksekusi alur pengiriman bantuan via service bantuan pengguna (`apps/api/src/auth/service.ts`).
     3. Periksa tabel `UserActivityLog` dan service telemetry (`apps/telemetry`).
   - *Ekspektasi*:
     - Error ditangkap dengan rapi dan dicatat pada log telemetri dengan level error yang informatif.
     - Pencatatan aktivitas `recordUserActivity` untuk event `SUPPORT_REQUEST_SENT` tidak memicu crash unhandled rejection pada aplikasi API.
     - Halaman etalase publik (`/`, `/terms`, `/privacy`) tetap dapat diakses normal dengan status HTTP 200 tanpa degradasi performa.
