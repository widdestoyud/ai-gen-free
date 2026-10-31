---
doc_type: guardian-brief
unit_id: TASK-20261030-CUSTOMER-SUPPORT
feature: home
guardian: guardian-home
status: Pre-Flight Brief
date: 2026-10-30
---

# Guardian Brief: TASK-20261030-CUSTOMER-SUPPORT — Fitur Home & Telemetry

Tanggal: 2026-10-30 · Guardian: `guardian-home` · Status: Pre-Flight Brief

## Unit
- **Unit ID**: `TASK-20261030-CUSTOMER-SUPPORT`
- **Judul Permohonan**: Halaman & Endpoint Layanan Pengaduan / Bantuan Pelanggan (`/app/support` & `POST /customer/support`)
- **Tipe Perubahan**: `fitur_baru`
- **Deskripsi Ringkas**: Penambahan kanal bantuan pelanggan terautentikasi pada rute `/app/support` (diakses dari menu akun bawah sidebar `AppWorkspace` tepat di bawah menu Bahasa) untuk mengirim tiket pengaduan berbasis 5 kategori topik (`invoice`, `billing`, `generate`, `account`, `other`) langsung ke `support@satulabs.id` melalui `EmailPort` (`apps/api/src/mail/smtp.ts`), disertai pencatatan observabilitas non-blocking pada `UserActivityLog` (`SUPPORT_REQUEST_SENT`) tanpa perubahan skema database Prisma.

## Journey Terdampak
- **Journey Utama**: Journey 3 — Event Aktivitas/Log → Telemetry & Sync → Tampilan Admin Audit / Activities (`docs/knowledge/01-home/Journey-Flow.md:92-137`).
- **Langkah Spesifik**:
  - Langkah 1 (`Pencatatan Aksi User` di `apps/api/src/activity/service.ts:16-49`): Penambahan pemanggilan `recordUserActivity` dengan aksi `SUPPORT_REQUEST_SENT` saat pelanggan berhasil mengirim formulir bantuan pada `POST /customer/support`.
  - Langkah 7 (`Inspeksi Aktivitas Spesifik User` di `apps/web/views/admin/users/components/user-detail.tsx:104` & `apps/web/views/admin/users/components/user-activity-table.tsx:23-39, 57-86`): Penampilan log aktivitas `SUPPORT_REQUEST_SENT` beserta metadata (`category`, panjang pesan, dsb.) melalui endpoint `GET /api/admin/users/:id/activities` (`apps/api/src/routes/admin.ts:380-390`).
- **Dampak Pengalaman Pengguna**:
  - Pelanggan yang sudah login mendapatkan akses cepat ke halaman `/app/support` dalam dua bahasa (`id` dan `en`) dari menu akun sidebar tanpa harus mengetik ulang alamat email mereka.
  - Tim operasional dan admin dapat memverifikasi jejak pengiriman tiket bantuan pelanggan secara transparan melalui tabel riwayat aktivitas pengguna di panel Admin (`/admin/users/[id]`) serta log sistem Telemetry.

## Halaman & Endpoint Disentuh (owner/konsumen)
| Tipe | Path / Route | Peran Fitur Ini (Owner / Konsumen) | Detail Modifikasi / Panggilan |
|---|---|---|---|
| Halaman | `/app/support` (`apps/web/app/app/support/page.tsx` → `apps/web/views/app/support/`) | Konsumen / Lintas Domain (`auth` & `home`) | Halaman formulir bantuan pelanggan terautentikasi dengan 5 kategori topik, placeholder dinamis, validasi 10–2.000 karakter, dan lokalisasi `id`/`en`. Wajib didaftarkan pada matriks kepemilikan halaman di `docs/knowledge/00-MOC.md:29-67`. |
| Komponen Shell | `apps/web/components/app-workspace.tsx:190-298` | Konsumen | Penambahan item menu navigasi menuju `/app/support` di dalam dropdown menu akun bawah sidebar, tepat di bawah item menu Bahasa (`apps/web/components/app-workspace.tsx:215-282`) dan sebelum divider tombol Keluar. |
| Endpoint | `POST /api/support` → `POST /customer/support` | Konsumen / Lintas Domain (`auth` & `home`) | Endpoint pengiriman keluhan pelanggan (`{ category, message }`) dengan rate limit 5x per 30 menit per user (`packages/core/src/config/rate-limit.config.ts`), mengirim email via `EmailPort` (`apps/api/src/mail/smtp.ts`), dan memicu `recordUserActivity` (`SUPPORT_REQUEST_SENT`). Wajib terdaftar di `apps/web/lib/api-mapping.ts` dan `docs/knowledge/00-MOC.md:68-214`. |
| Endpoint | `GET /api/admin/users/:id/activities` → `/admin/users/:id/activities` | **Owner (`guardian-home`)** | Endpoint milik `guardian-home` (`apps/api/src/routes/admin.ts:380-390` & `apps/api/src/activity/service.ts:51-98`) yang menyajikan daftar `UserActivityLog` termasuk entri baru `SUPPORT_REQUEST_SENT` ke `UserActivityTable` (`apps/web/views/admin/users/components/user-activity-table.tsx:23-39`) dan label aksi di `apps/web/lib/admin.ts:81-99`. |

## Invariant Wajib Dijaga
- [ ] **Pencatatan Aktivitas Bersifat Non-Blocking (`apps/api/src/activity/service.ts:16-49`)**: Pemanggilan `recordUserActivity({ userId, action: "SUPPORT_REQUEST_SENT", req, metadata })` tidak boleh menggagalkan atau memblokir respons HTTP 200 kepada pelanggan apabila email bantuan sudah berhasil dikirim oleh SMTP.
- [ ] **Zero Schema Change pada Prisma (`prisma/schema.prisma:394-413`)**: Tidak boleh menambahkan tabel baru di database; jejak pengiriman bantuan menggunakan model `UserActivityLog` yang sudah ada melalui kolom `action` (`"SUPPORT_REQUEST_SENT"`) dan `metadata` JSON (mis. `{ category, subject, messageLength }`).
- [ ] **Kepatuhan Deliverabilitas Email & Anti-Spoofing SPF/DKIM/DMARC (`apps/api/src/mail/smtp.ts:78-110`)**:
  - Header `From` wajib tetap menggunakan alamat email domain terotorisasi dari konfigurasi SMTP (`"<email_pelanggan> via SatuLabs" <noreply@satulabs.id>` atau mengekstrak alamat pengirim dari `SMTP_FROM`), **bukan** mengganti alamat pengirim menjadi `@gmail.com`/`@yahoo.com` milik pelanggan secara langsung agar tidak ditolak oleh kebijakan DMARC/SPF.
  - Header `Reply-To` wajib diset ke `<email_pelanggan>` dari sesi server (`session.userId`), dan `To` diset ke `process.env.SUPPORT_EMAIL ?? "support@satulabs.id"`.
  - Email wajib menyertakan format `multipart/alternative` (`text` polos dan `html` via `renderEmailLayout` di `apps/api/src/mail/smtp.ts:12-70`), `messageId` kanonik berdomain `@satulabs.id`, serta penandatanganan DKIM otomatis via `resolveDkimConfig()` (`apps/api/src/mail/smtp.ts:78-91`).
- [ ] **Preservasi 100% Kamus Teks i18n Eksisting (`apps/web/messages/id.json` & `apps/web/messages/en.json`)**: Penambahan kunci terjemahan baru (`nav.support` dan namespace `support.*`) dilarang menghapus, memotong, atau mengubah kunci salinan teks eksisting (`docs/knowledge/01-home/Capabilities-And-Boundaries.md:57-58`).
- [ ] **Arsitektur Web, Pemetaan API, & Bebas Inline Styles (ADR 0011, ADR 0013, ADR 0016, ADR 0017)**:
  - Route entry di `apps/web/app/app/support/page.tsx`, presentasi di `apps/web/views/app/support/`, dan logika state/submit di custom hook `apps/web/hooks/use-support.ts` (ADR 0013 & ADR 0017).
  - Seluruh komponen UI wajib menggunakan komponen Mantine / CSS Modules tanpa `style={{ ... }}` inline (ADR 0011).
  - Payload `{ category, message }` dikirim murni sebagai JSON body pada `POST /api/support`, dilarang melewati query string (ADR 0016).
  - Rute `POST /api/support` → `/customer/support` wajib didaftarkan di `apps/web/lib/api-mapping.ts` (ADR 0017).

## Known Pitfalls
- **Potensi Kesalahan 1: HTML / Header Injection pada Email Support (`apps/api/src/mail/smtp.ts`)**:
  - *Deskripsi*: Pelanggan mengetik tag `<script>`, `<img onerror=...>`, atau karakter newline `\r\n` pada pesan atau nama tampilan yang kemudian dirender mentah ke dalam template HTML `renderEmailLayout` atau header `From`.
  - *Cara Menghindari*: Lakukan sanitasi / HTML-escape (`&`, `<`, `>`, `"`, `'`) pada seluruh input dinamis (`message`, `displayName`, `email`) sebelum dimasukkan ke `contentHtml`, konversi newline `\n` menjadi `<br>` setelah di-escape, dan bersihkan karakter kontrol (`\r`, `\n`, `"`) pada nama pengirim di header `From`.
- **Potensi Kesalahan 2: Kegagalan SPF/DMARC Akibat Memakai Email Pelanggan sebagai `From` Address**:
  - *Deskripsi*: Menetapkan `from: user.email` (misal `user@gmail.com`) saat mengirim lewat server SMTP SatuLabs akan menyebabkan email ditolak atau masuk spam di `support@satulabs.id` karena pelanggaran DMARC/SPF Gmail/Yahoo.
  - *Cara Menghindari*: Gunakan display name `"<email_pelanggan> via SatuLabs" <noreply@satulabs.id>` (dengan alamat email aktual tetap berasal dari domain `satulabs.id` / `SMTP_FROM`) dan pasang alamat email pelanggan pada header `replyTo: user.email`.
- **Potensi Kesalahan 3: Label & Filter `SUPPORT_REQUEST_SENT` Tidak Dikenali di Tabel Aktivitas Admin (`apps/web/lib/admin.ts:81-99` & `apps/web/views/admin/users/components/user-activity-table.tsx:23-39`)**:
  - *Deskripsi*: Aksi `SUPPORT_REQUEST_SENT` tampil sebagai string mentah tanpa warna kategori atau tidak dapat difilter oleh admin pada halaman `/admin/users/[id]`.
  - *Cara Menghindari*: Tambahkan pemetaan label `"SUPPORT_REQUEST_SENT": "Kirim Tiket Bantuan"` pada `ACTIVITY_LABELS` di `apps/web/lib/admin.ts:81-95` serta dukung pewarnaan badge dan opsi filter di `apps/web/views/admin/users/components/user-activity-table.tsx:23-39`.
- **Potensi Kesalahan 4: Kebocoran IDOR atau Pengambilan Email dari Request Body (Pelanggaran ADR 0014)**:
  - *Deskripsi*: Endpoint menerima `email` atau `userId` dari payload JSON klien sehingga pengguna dapat memalsukan identitas pengirim keluhan.
  - *Cara Menghindari*: Abaikan atau tolak field identitas dari body request; ambil `userId`, `email`, dan `displayName` mutlak dari sesi server (`session.userId`) melalui query database di backend.

## Skenario Wajib Diuji QA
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
     - Tanpa sesi login ditolak dengan HTTP 401 (`A001`).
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
