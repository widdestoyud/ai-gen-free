---
feature: billing
guardian: guardian-billing
doc_type: rca
source_commit: 4e1cbfe
updated: 2026-11-13
tags: [guardian/billing, doc/rca]
---

> [!WARNING] Diekstrak dari commit 4e1cbfe. Perubahan payment/wallet yang belum di-commit di main saat 2026-11-13 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Riwayat RCA & Pitfalls: Dompet Koin & Ledger (Billing)

Dokumen ini mencatat potensi jebakan teknis (*known pitfalls*), rangkuman insiden akar masalah (*Root Cause Analysis*), serta panduan langkah demi langkah (*playbook*) untuk menelusuri kegagalan sistem pada domain Dompet Koin & Ledger (`guardian-billing`).

---

## Known Pitfalls

1. **Drift Nilai Saldo Pengguna Akibat Mutasi Konkuren (*Race Condition Drift*)**:
   - *Gejala*: Saldo koin pengguna berkurang tidak proporsional atau bertambah secara tidak konsisten ketika pengguna mengajukan beberapa tugas AI simultan bersamaan dengan persetujuan top-up.
   - *Penyebab*: Menggunakan operasi baca-lalu-tulis non-atomik pada satu kolom saldo tanpa penguncian transaksi atau mengandalkan kolom cache `availableCached`.
   - *Pencegahan*: Saldo koin pengguna selalu dihitung on-demand melalui agregasi SQL SUM pada tabel `LedgerEntry` via `computeBalance` (`packages/wallet/src/ledger.ts:32-63`). Setiap mutasi saldo wajib mengunci baris dompet melalui raw SQL `SELECT "userId" FROM "Wallet" WHERE "userId" = $userId FOR UPDATE` (`packages/wallet/src/ledger.ts:127`, `packages/wallet/src/ledger.ts:208`, `packages/wallet/src/ledger.ts:241`, `apps/api/src/wallet/service.ts:602`).

2. **Kebocoran Detail Database dan Stack Trace pada Kegagalan Transaksi Finansial (`rca-database-error-disclosure.md`)**:
   - *Gejala*: Ketika terjadi gangguan koneksi database PostgreSQL (circuit breaker pool terpicu), respons endpoint API membocorkan query SQL internal, baris pemanggilan ORM Prisma, serta path direktori server ke peramban pengguna.
   - *Penyebab*: Fastify error handler default meneruskan pesan exception mentah tanpa proses sanitasi ke respons HTTP JSON.
   - *Pencegahan*: Seluruh exception transaksi keuangan ditangani melalui handler tersanitasi `sendError` (`apps/api/src/http.ts:1-70`), memetakan error infrastruktur ke kode terstandarisasi `E001` (`NOT_READY`) tanpa membocorkan struktur tabel internal (`docs/rca/rca-database-error-disclosure.md:1-50`).

3. **Duplikasi Kredit Poin Kurasi Akibat Double-Click Operator Admin**:
   - *Gejala*: Operator admin mengklik tombol "Setujui" dua kali secara cepat pada invoice transfer manual sehingga pengguna menerima saldo koin dua kali lipat.
   - *Penyebab*: Transaksi persetujuan tidak memiliki kunci idempotensi unik atau tidak memeriksa status awal tagihan secara atomik.
   - *Pencegahan*: Fungsi `approveInvoice` (`apps/api/src/wallet/service.ts:585-667`) mengunci baris invoice dengan kondisi `updateMany where status = 'awaiting_review'`, menggunakan kunci mutasi unik `topup:<invoiceId>`, dan mencakup penanganan graceful jika terjadi konflik Postgres `P2002` (`apps/api/src/wallet/service.ts:661-664`).

4. **Ketergantungan Polling Klien yang Membebani Kinerja Server (*Client Polling Storm*)**:
   - *Gejala*: Ribuan klien aktif memanggil `GET /api/wallet` dan `GET /api/invoices` setiap 2–3 detik untuk mendeteksi konfirmasi pembayaran, menimbulkan lonjakan beban CPU dan koneksi database.
   - *Penyebab*: Frontend mengimplementasikan interval polling berkala alih-alih mengandalkan arsitektur berbasis event (*event-driven*).
   - *Pencegahan*: Dilarang keras melakukan polling klien (`apps/web/AGENTS.md:50`). Komunikasi status tagihan dan saldo dompet disalurkan secara eksklusif via Server-Sent Events (SSE) `/invoices/events` (`apps/api/src/routes/wallet.ts:145-202`) dan `/admin/invoices/events` (`apps/api/src/routes/wallet.ts:303-360`). Klien Next.js hanya menginvalidasi query cache saat menerima pesan `invoice_updated` (`apps/web/components/app-workspace.tsx:65-98`).

5. **Lockup Kueri Pembacaan Akibat Penanganan Kedaluwarsa Tagihan Sinkron**:
   - *Gejala*: Kueri pengambilan daftar invoice `GET /invoices` atau `GET /customer/coin` mengalami timeout saat sistem mendeteksi ratusan tagihan yang kedaluwarsa secara bersamaan.
   - *Penyebab*: Mengeksekusi penulisan transaksi kedaluwarsa (`updateMany`) secara sinkron di tengah alur pembacaan kueri GET pengguna.
   - *Pencegahan*: Proses kedaluwarsa dipisahkan secara terisolasi (*decoupled*) melalui scheduler interval latar belakang `startInvoiceExpirationScheduler` (`apps/api/src/wallet/service.ts:264-292`) dan pemicu lazy non-blocking `triggerLazyAutoExpire` (`apps/api/src/wallet/service.ts:246-253`) dengan pendinginan 30 detik via `setImmediate`. Kueri baca admin menyaring kedaluwarsa secara virtual via filter SQL tanpa write transaction sinkron (`apps/api/src/wallet/service.ts:314-352`).

6. **Poin Tertahan Permanen Akibat Kegagalan Eksekusi Worker AI Tanpa Release**:
   - *Gejala*: Saldo *held* pengguna bertambah terus sementara saldo *available* berkurang, padahal antrean pekerjaan AI sudah tidak berjalan.
   - *Penyebab*: Worker eksekusi AI mengalami kegagalan tak terduga (*crash* / OOM) sebelum sempat memanggil `releaseJob`.
   - *Pencegahan*: Rekonsiliasi berkala dilakukan pada pekerjaan AI berstatus gagal atau terhenti dengan memanggil `releaseJob({ userId, jobId, amount })` (`packages/wallet/src/ledger.ts:225-257`) untuk membatalkan entri hold menjadi `void` dan mengembalikan kuota koin pengguna ke saldo *available*.

7. **Celah Eksploitasi Saldo via Otomasi Kompensasi pada Formulir Bantuan Pengguna**:
   - *Gejala*: Penyerang mengirim tiket pengaduan berulang via `/customer/support` dengan harapan memicu auto-refund atau manipulasi saldo instan.
   - *Penyebab*: Pengikatan logika mutasi kredit atau rollback transaksi secara otomatis pada handler pesan bantuan.
   - *Pencegahan*: Larangan keras menyematkan automasi kompensasi saldo pada formulir aduan pengguna (`/customer/support`). Seluruh tiket bantuan kategori billing atau generate murni diteruskan via email terenkripsi SSL Hostinger (`apps/api/src/mail/smtp.ts:168-177, 290-355`) tanpa menyentuh tabel `Wallet` atau `LedgerEntry` (Zero-Touch Financial Shield, `apps/api/src/auth/service.ts:1932-1996`). Penyesuaian saldo hanya dapat dilakukan secara manual dan terkurasi oleh administrator berwenang melalui `/admin/topup/poin/:userId` (`apps/api/src/admin/service.ts:666-704`).

8. **Ketiadaan Siaran SSE pada Auto-Expire, Misrepresentasi Gateway Non-Midtrans di AdminInbox, & Disparitas TTL Kedaluwarsa (`RCA-20261113-BILLING-01`)**:
   - *Gejala*: Pada dashboard `/admin`, invoice online DOKU (`INV-809D603B` dan `INV-49B6CA5D`) dirender sebagai `"Manual Transfer"` dengan status `"Belum bayar — unggah bukti"` tanpa tombol `"Cek Gateway"`, serta tampilan status pada `/admin` tidak otomatis berubah menjadi `"Kedaluwarsa"` secara realtime ketika masa aktif 10 menit (`gatewayExpiredAt`) berakhir.
   - *Penyebab*: Fungsi `autoExpireInvoices()` (`apps/api/src/wallet/service.ts:230-241`) dan `checkPaymentStatus()` (`apps/api/src/wallet/payment.ts:528-542`) mengubah status database ke `"expired"` tanpa memanggil `publishInvoiceEvent()` ke Redis SSE; komponen `AdminInbox` (`apps/web/views/admin/components/admin-inbox.tsx:565-600, 618, 686, 728, 815-817, 848`) menggunakan pengecekan biner `item.paymentMethod === "midtrans"` dan mengabaikan `isGatewayExpired`; fungsi `statusLabel()` (`apps/api/src/wallet/service.ts:1031-1048`) mengembalikan `"Belum bayar — unggah bukti"` secara statis; serta adanya ketidaksinkronan TTL fallback saat `gatewayExpiredAt` bernilai `null` antara `payment_settings` (`onlineExpiryMinutes: 10`, `manualExpiryMinutes: 60` di `apps/api/src/admin/service.ts:61-62`), `serializeInvoice()` (`60 menit` di `apps/api/src/wallet/service.ts:994-1008`), dan filter SQL `autoExpireInvoices` / `listAdminInvoices` / `listNotifications` / `submitProof` (`24 jam` di `apps/api/src/wallet/service.ts:195, 309, 408, 487`).
   - *Pencegahan*: Setiap mutasi status invoice ke `"expired"` pada `autoExpireInvoices()` dan `checkPaymentStatus()` wajib mempublikasikan `publishInvoiceEvent()` (`apps/api/src/wallet/service.ts:39-75`); `AdminInbox` wajib mendeteksi seluruh provider gateway online (`doku`, `midtrans`, `xendit`, `dana`, `online`) dan menjadwalkan one-shot timer pada `gatewayExpiredAt` tanpa polling; `statusLabel()` wajib membedakan label online vs manual; serta `createInvoice()` (`apps/api/src/wallet/service.ts:115-126`) dan seluruh kalkulasi cutoff kedaluwarsa wajib mengacu konsisten pada `payment_settings`.

---

## Riwayat RCA

Berikut adalah arsip dokumen insiden dan investigasi teknis terkait domain Dompet Koin & Ledger:

- [[../../rca/RCA-2026-11-13-BILLING-ADMIN-DASHBOARD-AND-EXPIRY.md|RCA: Misrepresentasi Metode Pembayaran Online (DOKU) sebagai Manual Transfer & Keterlambatan Sinkronisasi Auto-Expire 10 Menit pada Admin Dashboard]]
  - *File Dokumen*: `docs/rca/RCA-2026-11-13-BILLING-ADMIN-DASHBOARD-AND-EXPIRY.md`
  - *Tanggal Kejadian*: 13 November 2026.
  - *Akar Masalah*: Komponen `AdminInbox` (`apps/web/views/admin/components/admin-inbox.tsx:568, 728`) hanya mengenali `"midtrans"` sebagai pembayaran online sehingga transaksi `"doku"` dilabeli `"Manual Transfer"` dan kehilangan tombol `"Cek Gateway"` (`apps/web/views/admin/components/admin-inbox.tsx:686, 848`); fungsi `statusLabel()` (`apps/api/src/wallet/service.ts:1031-1048`) mengembalikan `"Belum bayar — unggah bukti"` untuk seluruh invoice `unpaid`; proses `autoExpireInvoices()` (`apps/api/src/wallet/service.ts:230-241`) dan `checkPaymentStatus()` (`apps/api/src/wallet/payment.ts:528-542`) memutasi status DB menjadi `"expired"` tanpa memancarkan event SSE `publishInvoiceEvent()` sehingga layar `/admin` tidak menyegarkan data; serta inkonsistensi konstanta waktu kedaluwarsa (10 menit di `apps/api/src/admin/service.ts:61-62` vs 60 menit di `apps/api/src/wallet/payment.ts:66-70` & `apps/api/src/wallet/service.ts:1000-1008` vs 24 jam di `apps/api/src/wallet/service.ts:195, 235, 309, 408, 487`) yang menyebabkan invoice berumur 60 menit s/d 24 jam tanpa `gatewayExpiredAt` tampil sebagai `"Kedaluwarsa"` di dalam tab `"Pending / Open"`.
  - *Solusi & Mitigasi*: Memperbarui `AdminInbox` agar mendukung multi-provider (`doku`, `midtrans`, `xendit`, `dana`, `online`) dan menampilkan `"Cek Gateway"` serta one-shot timer pada `gatewayExpiredAt`, memancarkan `publishInvoiceEvent()` pada `autoExpireInvoices()` dan `checkPaymentStatus()`, menyesuaikan `statusLabel()` untuk pembayaran online, serta menyelaraskan penetapan `gatewayExpiredAt` sejak `createInvoice()` dan cutoff SQL berdasarkan `payment_settings`.

- [[../../rca/RCA-2026-10-09-DANA-REFUND-AND-CANCEL-INQUIRY.md|RCA: Kendala Pengujian Sandbox DOKU / DANA SNAP API: Refund Order & Cancel Order]]
  - *File Dokumen*: `docs/rca/RCA-2026-10-09-DANA-REFUND-AND-CANCEL-INQUIRY.md`
  - *Tanggal Kejadian*: 09 Oktober 2026.
  - *Akar Masalah*: Skenario pembatalan (*cancel order*) dan pengembalian dana (*refund order*) pada pengujian sandbox payment gateway mengembalikan error penolakan transaksi, yang menuntut pemisahan tegas antara status invoice lunas (`paid`) yang tidak boleh dibatalkan secara sepihak dan mekanisme pembatalan invoice terbuka (`unpaid`) berproteksi status.
  - *Solusi & Mitigasi*: Menegakkan invariant pada `cancelInvoiceForUser` (`apps/api/src/wallet/service.ts:798-800`) dan `cancelInvoiceForAdmin` (`apps/api/src/wallet/service.ts:874-876`) yang melarang mutasi pembatalan pada tagihan berstatus `paid` (melempar `INVOICE_NOT_PAYABLE`), serta merancang arsitektur mutasi tipe `refund` pada ledger untuk pengembalian dana resmi.

- [[../../rca/rca-database-error-disclosure.md|RCA: Database Error & Stack Trace Disclosure on API Endpoints]]
  - *File Dokumen*: `docs/rca/rca-database-error-disclosure.md`
  - *Tanggal Kejadian*: 06 Oktober 2026.
  - *Akar Masalah*: Kegagalan koneksi database akibat saturasi connection pool membocorkan jejak stack trace internal dan cuplikan kode ORM Prisma ke antarmuka pengguna pada respons API.
  - *Solusi & Mitigasi*: Memperbaiki handler error backend `sendError` (`apps/api/src/http.ts:36-70`) agar seluruh exception database dan Prisma ditangkap secara aman, menyembunyikan detail skema internal tabel `Wallet` dan `LedgerEntry`, serta memetakan respons ke kode terstandarisasi `E001` (`NOT_READY`).

---

## Playbook Telusur

Jika tim operasional mendapati keluhan mengenai ketidaksesuaian saldo koin, invoice macet pada antrean kurasi, atau event realtime tidak diterima:

### Langkah 1: Periksa Saldo dan Agregasi Buku Besar di PostgreSQL
1. Buka sesi koneksi database PostgreSQL via `psql` atau Prisma Studio:
   ```sql
   -- Periksa baris model dompet pengguna
   SELECT "userId", "availableCached", "version", "updatedAt" FROM "Wallet" WHERE "userId" = '<user-id>';

   -- Periksa akumulasi mutasi buku besar riil
   SELECT "type", "status", COUNT(*), SUM("amount")
   FROM "LedgerEntry"
   WHERE "userId" = '<user-id>'
   GROUP BY "type", "status";
   ```
2. Hitung manual saldo riil: `(topup + refund + adjust - capture) - (pending hold)`. Bandingkan hasilnya dengan output endpoint `GET /customer/coin` (`apps/api/src/routes/wallet.ts:122-128`).
3. Jika ditemukan perbedaan dengan `availableCached`, jalankan penyelarasan cache via `refreshWalletCache('<user-id>')` (`packages/wallet/src/ledger.ts:168-175`).

### Langkah 2: Periksa Status Tagihan dan Log Audit Kurasi
1. Kueri status terkini invoice yang dilaporkan:
   ```sql
   SELECT id, "uniqueCode", status, "amountIdr", points, "proofStorageKey", "proofSubmittedAt", "paidAt", "reviewedAt"
   FROM "Invoice"
   WHERE id = '<invoice-id>' OR "uniqueCode" = '<unique-code>';
   ```
2. Periksa jejak tindakan operator atau pengguna pada tabel `AuditLog`:
   ```sql
   SELECT id, "actorId", action, target, "createdAt", meta
   FROM "AuditLog"
   WHERE target = '<invoice-id>'
   ORDER BY "createdAt" DESC;
   ```
3. Pastikan tidak ada invoice berstatus `paid` yang memiliki entri audit `invoice.canceled`.

### Langkah 3: Periksa Aliran Event Realtime SSE dan Redis Multiplexer
1. Pastikan layanan Redis berjalan dan menerima koneksi dari instance Fastify backend:
   ```bash
   redis-cli ping
   # Pantau channel invoice events secara realtime:
   redis-cli psubscribe "invoice-events:*"
   ```
2. Periksa log Fastify backend untuk konfirmasi penerbitan pesan `publishInvoiceEvent` (`apps/api/src/wallet/service.ts:39-75`) dan pengiriman denyut jantung `:ping` setiap 15 detik (`apps/api/src/routes/wallet.ts:187-193`).
3. Jika koneksi SSE klien terputus mendadak, verifikasi penanganan reconnect otomatis di browser klien (`apps/web/components/app-workspace.tsx:84-88`).

### Langkah 4: Periksa Status Kedaluwarsa Tagihan
1. Periksa apakah invoice yang belum dibayar telah melewati batas kedaluwarsa:
   ```sql
   SELECT id, "uniqueCode", status, "gatewayExpiredAt", "createdAt"
   FROM "Invoice"
   WHERE status = 'unpaid' AND (
     "gatewayExpiredAt" <= NOW() OR
     ("gatewayExpiredAt" IS NULL AND "createdAt" <= NOW() - INTERVAL '24 HOURS')
   );
   ```
2. Verifikasi apakah fungsi `autoExpireInvoices()` (`apps/api/src/wallet/service.ts:193-241`) atau interval scheduler berjalan normal dengan memeriksa log `wallet.invoices_auto_expired`.
