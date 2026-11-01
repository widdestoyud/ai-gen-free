---
doc_type: guardian-brief
template_name: guardian-brief
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
feature: billing
guardian: guardian-billing
base_commit: 5c6e501101954fe5fad46a904b857bcca9c2d09f
date: 2026-11-01
status: Pre-Flight Brief
---

# Guardian Brief: TASK-20261101-EMAIL-ANTISPAM-FIX — Fitur Dompet Koin & Ledger (Billing)

Tanggal: 2026-11-01 · Guardian: `guardian-billing` · Status: Pre-Flight Brief

## Unit
- **Unit ID**: `TASK-20261101-EMAIL-ANTISPAM-FIX`
- **Judul Permohonan**: Pembersihan Anti-Spam Template Email (`apps/api/src/mail/smtp.ts`), Sanitasi Display Name Header Bantuan Pelanggan, dan Konfigurasi SMTP Hostinger (`smtp.hostinger.com:465`) dengan Jaminan Nol-Mutasi (*Zero-Mutation*) pada Dompet Koin & Buku Besar
- **Tipe Perubahan**: `perbaikan_bug` / `refaktor`
- **Deskripsi Ringkas**: Pengguna memilih Opsi A untuk menuntaskan akar masalah pengiriman email OTP, verifikasi akun, dan pengaduan pelanggan (*Customer Support*) yang kerap diklasifikasikan sebagai spam/junk oleh penyedia email besar (Yahoo, Google Workspace / Gmail, dan Hostinger Webmail). Masalah teknis bersumber dari:
  1. Template markup pada `renderEmailLayout` di `apps/api/src/mail/smtp.ts:58-60` yang menerapkan trik preheader tersembunyi berukuran font `1px` dan warna teks `#0d0f14` identik dengan warna latar belakang (*background* `#0d0f14`), memicu penalti filter spam `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`.
  2. Konstruksi header Display Name pengirim pada `sendSupportEmail` di `apps/api/src/mail/smtp.ts:253` (`"${cleanUserEmail} via SatuLabs" <${envelopeAddress}>`) yang menyertakan karakter `@` mentah di dalam Display Name, memicu heuristik anti-spoofing `FROM_NAME_HAS_EMAIL`.
  3. Konfigurasi SMTP Hostinger (`smtp.hostinger.com:465`) dengan enkripsi SSL/TLS langsung untuk menjaga konsistensi identitas PTR record, FCrDNS, dan reputasi IP pengirim.
  
  Sebagai pengawal domain **Dompet Koin & Ledger (Billing)**, evaluasi ini memastikan bahwa modifikasi transport dan templating email tidak membawa dampak samping pada siklus buku besar (*ledger lifecycle*), tidak menyentuh alur kurasi transfer manual, tidak melanggar *Zero-Touch Financial Shield*, dan mempertahankan integritas agregasi SQL SUM koin secara mutlak.

## Journey Terdampak
- **Journey Utama**:
  - **Alur Bantuan Pelanggan Terkait Tagihan & Saldo Koin (`04-billing/Capabilities-And-Boundaries.md:83-85` & `00-MOC.md:44, 124-125`)**: Pengguna yang menghadapi kendala transaksi tagihan (`category: 'billing'`, *"Tagihan & Billing"*) atau pemotongan koin Studio AI (`category: 'generate'`, *"Render & Pemotongan Saldo"*) mengirimkan pengaduan melalui form `/app/support` (`POST /customer/support`). Notifikasi diteruskan via `EmailPort.sendSupportEmail`.
  - **Alur Otentikasi Akses Ruang Billing & Invoice (`02-auth` & `04-billing`)**: Pengiriman kode OTP login dan verifikasi akun yang menjadi prasyarat keamanan wajib sebelum pengguna diizinkan masuk untuk melihat dompet koin (`/app/billing`) dan riwayat tagihan (`/invoices`).
- **Langkah Spesifik**:
  1. Pengguna atau sistem memicu pengiriman email notifikasi (OTP, verifikasi akun, atau tiket keluhan bantuan di `/app/support`).
  2. Lapisan presentasi email di `apps/api/src/mail/smtp.ts` merender tata letak HTML menggunakan `renderEmailLayout` tanpa trik preheader 1px bergradasi nol kontras.
  3. Pada pengiriman email bantuan pelanggan, header `From` diformat bersih tanpa karakter `@` di dalam Display Name, sementara alamat email pelanggan asli dialokasikan secara sah pada header `Reply-To`.
  4. NodeMailer mengirimkan pesan melalui transporter Hostinger SSL (`smtp.hostinger.com:465`).
  5. Sisi domain Billing: **Tidak ada eksekusi mutasi buku besar koin**, tidak ada pemanggilan `holdForJob`, `captureJob`, `releaseJob`, maupun perubahan status `Invoice`.
- **Dampak Pengalaman Pengguna**:
  - Pelanggan dan administrator menerima email transaksi, OTP, dan tiket pengaduan secara instan langsung di folder **Inbox** utama tanpa terlempar ke Spam/Junk.
  - Saldo koin Sparks, transaksi tagihan, dan mutasi buku besar pengguna terbukti aman 100% dari pemotongan atau interferensi tidak sah (*zero accidental financial perturbation*).

## Halaman & Endpoint Disentuh (owner/konsumen)
| Tipe | Path / Route | Peran Fitur Ini (Owner / Konsumen) | Detail Modifikasi / Panggilan |
|---|---|---|---|
| Modul Email Transport | `apps/api/src/mail/smtp.ts` | **Konsumen** (`billing` sebagai pemanfaat pesan bantuan billing/invoice) / **Owner**: `auth` & `infrastructure` | Menghapus trik preheader 1px low-contrast (`#0d0f14`), mensanitasi Display Name pengirim pada `sendSupportEmail` agar bebas karakter `@`, serta menyetel konfigurasi transport Hostinger SSL port 465. |
| Endpoint Bantuan | `POST /customer/support` (alias `POST /api/support`) | **Konsumen** (`billing`) / **Owner**: `auth` | Menerima pengaduan pelanggan berkategori `billing` dan `invoice`. Zero logic change pada router; tetap murni satu arah tanpa mutasi database finansial. |
| Modul Core Ledger | `packages/wallet/src/ledger.ts:1-265` | **Owner** (`guardian-billing`) | **100% FORBIDDEN PATH (ZERO-TOUCH)**. Dilarang memodifikasi fungsi kalkulasi saldo `computeBalance`, mutasi `adjustBalance`, maupun siklus reservasi job AI `holdForJob`, `captureJob`, `releaseJob`. |
| Modul Finansial API | `apps/api/src/wallet/service.ts:1-745` | **Owner** (`guardian-billing`) | **100% FORBIDDEN PATH (ZERO-TOUCH)**. Dilarang mengubah logika kurasi admin, approval bukti bayar, auto-expire, maupun SSE stream `/invoices/events`. |
| Skema Database | `prisma/schema.prisma` (`Wallet`, `LedgerEntry`, `Invoice`) | **Owner** (`guardian-billing`) | **ZERO SCHEMA CHANGE (FORBIDDEN PATH)**. Tidak ada penambahan kolom, tabel, atau relasi baru pada skema database. |

## Invariant Wajib Dijaga
- [ ] **1. Zero Mutation pada Dompet Koin & Ledger (Zero-Touch Financial Shield, `04-billing/Capabilities-And-Boundaries.md:83-85`)**:
  - Saluran pengiriman email bantuan pelanggan (`POST /customer/support`) dan sistem email notifikasi murni merupakan kanal komunikasi perpesanan.
  - Dilarang keras menambahkan logika yang secara otomatis memotong, menambah, mengembalikan (*auto-refund*), atau melepas hold (*auto-release*) saldo koin Sparks saat email dikirimkan.
- [ ] **2. Integritas Siklus Ledger ADR 0008 (`docs/adr/0008-credits-hold.md:1-16`)**:
  - Siklus penahanan koin `holdForJob` (`pending`), penarikan definitif `captureJob` (`posted`), dan pembatalan penahanan `releaseJob` (`posted`) di `packages/wallet/src/ledger.ts` adalah invariant tertutup yang tidak boleh dimodifikasi atau dipengaruhi oleh status pengiriman email SMTP.
- [ ] **3. Agregasi SQL SUM sebagai Sumber Kebenaran Tunggal Saldo (`packages/wallet/src/ledger.ts:32-63`)**:
  - Saldo koin pengguna (*available* dan *held*) wajib dihitung secara mutlak dari akumulasi riil entri `LedgerEntry` via `computeBalance`. Nilai `Wallet.availableCached` tidak boleh disentuh atau dimanipulasi secara artifisial oleh alur email.
- [ ] **4. Keutuhan Kurasi Bukti Transfer Manual Administrator (`04-billing/Capabilities-And-Boundaries.md:45-50`)**:
  - Transaksi persetujuan (`approveInvoice`) dan penolakan (`rejectInvoice`) pada tagihan transfer manual tetap memegang kendali penuh atas mutasi kredit topup di bawah raw query pessimistic row locking `SELECT ... FOR UPDATE`.
- [ ] **5. Larangan Mutlak Client Polling (Zero Polling, `AGENTS.md:50`)**:
  - Tidak diperkenankan menambahkan polling berulang (`refetchInterval` / `setInterval`) ke endpoint dompet atau invoice pasca pengiriman email. Seluruh pembaruan status transaksi keuangan tetap berbasis Server-Sent Events (SSE `/api/invoices/events`).
- [ ] **6. Isolasi Batasan File (Forbidden Paths Integrity)**:
  - Unit `TASK-20261101-EMAIL-ANTISPAM-FIX` dilarang menyentuh file di luar cakupan email transport (`apps/api/src/mail/smtp.ts` dan env konfigurasi terkait). Seluruh modul `packages/**` dan `prisma/schema.prisma` berada dalam status terkunci.

## Known Pitfalls
- **Potensi Kesalahan 1: Intersepsi atau Mutasi Saldo Otomatis pada Pengaduan Kategori `billing` / `generate`**:
  - *Deskripsi*: Tergoda menyisipkan logika penyesuaian saldo otomatis atau refund koin ketika pengguna mengirim tiket pengaduan berkategori `billing` ("Tagihan & Billing") atau `generate` ("Render & Pemotongan Saldo").
  - *Cara Menghindari*: Tegakkan invariant *Zero-Touch Financial Shield*. Tiket bantuan pelanggan hanya dicatat pada log aktivitas (`UserActivityLog`) dan diteruskan via email. Seluruh penyesuaian saldo koin wajib melalui persetujuan manual administrator via `/admin/topup/poin/:userId`.
- **Potensi Kesalahan 2: Format RFC 5322 Cacat pada Sanitasi Header Pengirim (`From` & `Reply-To`)**:
  - *Deskripsi*: Melakukan replace karakter `@` yang keliru sehingga mengorbankan integritas alamat email envelope, atau menghasilkan Display Name yang tidak ter-quote dengan benar sehingga email ditolak oleh MTA relay (*550 Invalid Address Syntax*).
  - *Cara Menghindari*: Pisahkan dengan tegas antara Display Name dan Envelope Address. Contoh:
    - Display Name: `"${cleanUserName} via SatuLabs"` di mana karakter `@` pada `cleanUserName` telah disanitasi (misal mengambil bagian sebelum `@` atau nama tampilan profil).
    - Envelope Address: tetap menggunakan alamat terverifikasi sistem `<noreply@satulabs.id>` atau envelope Hostinger yang sah.
    - Header `Reply-To`: tetap memuat alamat email asli pelanggan (`cleanUserEmail`) agar balasan dari tim support dapat langsung terkirim ke pelanggan.
- **Potensi Kesalahan 3: Menghilangkan Kompatibilitas Preheader Inbox Secara Berlebihan**:
  - *Deskripsi*: Menghapus elemen preheader sepenuhnya sehingga antarmuka klien email (Gmail/Apple Mail) menampilkan cuplikan teks acak dari footer template email.
  - *Cara Menghindari*: Terapkan teknik preheader standar industri yang ramah anti-spam: sembunyikan teks menggunakan `display: none; max-height: 0px; overflow: hidden; mso-hide: all;` tanpa menambahkan `font-size: 1px; line-height: 1px;` dan tanpa menyamakan warna teks dengan warna latar belakang (`color: #0d0f14` pada background `#0d0f14`).

## Skenario Wajib Diuji QA
1. **Skenario Positif (Happy Path — Pengiriman Email Dukungan Topik Billing & Integritas Inbox)**:
   - *Langkah*:
     1. Login sebagai pelanggan yang memiliki saldo koin di akunnya.
     2. Catat saldo koin terkini via `GET /customer/coin` (misal 50 Sparks, held 0).
     3. Akses formulir `/app/support`, pilih kategori `billing` ("Tagihan & Billing"), ketik pesan konfirmasi transaksi, lalu kirim (`POST /customer/support`).
     4. Periksa kotak masuk tujuan (`support@satulabs.id`) dan log SMTP.
   - *Ekspektasi*:
     - Email berhasil terkirim melalui transport Hostinger (`smtp.hostinger.com:465`).
     - Header `From` tidak memuat karakter `@` di dalam Display Name (contoh: `"Budi via SatuLabs" <noreply@satulabs.id>` atau `"user123 via SatuLabs" <noreply@satulabs.id>`).
     - Header `Reply-To` terisi alamat email pelanggan dengan tepat.
     - Body HTML email tidak memuat atribut font 1px atau warna teks bergradasi rendah/identik dengan latar belakang.
     - Email lolos filter spam (skor SpamAssassin di bawah ambang batas) dan mendarat di **Inbox**.
     - Nilai saldo `available` dan `held` pada `GET /customer/coin` serta riwayat `LedgerEntry` tetap **sama persis sebelum dan sesudah pengiriman** (Zero Mutation).
2. **Skenario Negatif (Edge Case / Security — Sanitasi Header Injection & Percobaan Manipulasi Finansial)**:
   - *Langkah*:
     1. Kirim permohonan bantuan via `POST /customer/support` dengan memanipulasi payload HTTP untuk menyisipkan karakter baris baru (`\r\n`), tag HTML, atau karakter `@` berulang pada nama tampilan.
     2. Sertakan pula atribut saldo palsu pada JSON body: `{ "category": "billing", "message": "Refund please", "amount": 1000, "points": 1000 }`.
   - *Ekspektasi*:
     - Fungsi sanitasi `sanitizeHeaderToken` dan pembersihan Display Name menolak atau membersihkan karakter injeksi baris baru sehingga header email tidak terkompromi (*no SMTP header injection*).
     - Backend Fastify mengabaikan atribut keuangan (`amount`, `points`), tidak memicu penyesuaian saldo, dan tidak menyentuh tabel `Wallet` atau `LedgerEntry`.
3. **Skenario Regresi Journey Terkait (Billing & Ledger Regression Check)**:
   - *Langkah*:
     1. Jalankan pengujian mutasi buku besar koin yang ada: topup via approval admin (`POST /admin/invoices/:id/approve`), reservasi job AI Studio (`holdForJob`), dan penyelesaian job (`captureJob`).
     2. Verifikasi perhitungan saldo via `computeBalance` di `packages/wallet/src/ledger.ts`.
   - *Ekspektasi*:
     - Seluruh alur kalkulasi saldo, locking baris PostgreSQL `FOR UPDATE`, dan notifikasi SSE `/invoices/events` tetap berjalan 100% normal dan deterministik tanpa terpengaruh oleh perbaikan anti-spam pada lapisan SMTP.
