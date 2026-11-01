---
feature: billing
guardian: guardian-billing
doc_type: rca
source_commit: 5c6e501
updated: 2026-11-01
tags: [guardian/billing, doc/rca]
---

> [!WARNING] Diekstrak dari commit cb5f3d9. Perubahan payment/wallet yang belum di-commit di main saat 2026-10-23 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Riwayat RCA & Pitfalls: Dompet Koin & Ledger (Billing)

Dokumen ini mencatat potensi jebakan teknis (*known pitfalls*), rangkuman insiden akar masalah (*Root Cause Analysis*), serta panduan langkah demi langkah (*playbook*) untuk menelusuri kegagalan sistem pada domain Dompet Koin & Ledger (`guardian-billing`).

---

## Known Pitfalls

1. **Drift Nilai Saldo Pengguna Akibat Mutasi Konkuren (*Race Condition Drift*)**:
   - *Gejala*: Saldo koin pengguna berkurang tidak proporsional atau bertambah secara tidak konsisten ketika pengguna mengajukan beberapa tugas AI simultan bersamaan dengan persetujuan top-up.
   - *Penyebab*: Menggunakan operasi baca-lalu-tulis non-atomik pada satu kolom saldo tanpa penguncian transaksi atau mengandalkan kolom cache `availableCached`.
   - *Pencegahan*: Saldo koin pengguna selalu dihitung on-demand melalui agregasi SQL SUM pada tabel `LedgerEntry` via `computeBalance` (`packages/wallet/src/ledger.ts:32-63`). Setiap mutasi saldo wajib mengunci baris dompet melalui raw SQL `SELECT "userId" FROM "Wallet" WHERE "userId" = $userId FOR UPDATE` (`packages/wallet/src/ledger.ts:127`, `packages/wallet/src/ledger.ts:208`, `packages/wallet/src/ledger.ts:241`, `apps/api/src/wallet/service.ts:526`).

2. **Kebocoran Detail Database dan Stack Trace pada Kegagalan Transaksi Finansial (`rca-database-error-disclosure.md`)**:
   - *Gejala*: Ketika terjadi gangguan koneksi database PostgreSQL (circuit breaker pool terpicu), respons endpoint API membocorkan query SQL internal, baris pemanggilan ORM Prisma, serta path direktori server ke peramban pengguna.
   - *Penyebab*: Fastify error handler default meneruskan pesan exception mentah tanpa proses sanitasi ke respons HTTP JSON.
   - *Pencegahan*: Seluruh exception transaksi keuangan ditangani melalui handler tersanitasi `sendError` (`apps/api/src/http.ts:1-70`), memetakan error infrastruktur ke kode terstandarisasi `E001` (`NOT_READY`) tanpa membocorkan struktur tabel internal (`docs/rca/rca-database-error-disclosure.md:1-50`).

3. **Duplikasi Kredit Poin Kurasi Akibat Double-Click Operator Admin**:
   - *Gejala*: Operator admin mengklik tombol "Setujui" dua kali secara cepat pada invoice transfer manual sehingga pengguna menerima saldo koin dua kali lipat.
   - *Penyebab*: Transaksi persetujuan tidak memiliki kunci idempotensi unik atau tidak memeriksa status awal tagihan secara atomik.
   - *Pencegahan*: Fungsi `approveInvoice` (`apps/api/src/wallet/service.ts:512-594`) mengunci baris invoice dengan kondisi `updateMany where status = 'awaiting_review'`, menggunakan kunci mutasi unik `topup:<invoiceId>`, dan mencakup penanganan graceful jika terjadi konflik Postgres `P2002` (`apps/api/src/wallet/service.ts:585-591`).

4. **Ketergantungan Polling Klien yang Membebani Kinerja Server (*Client Polling Storm*)**:
   - *Gejala*: Ribuan klien aktif memanggil `GET /api/wallet` dan `GET /api/invoices` setiap 2–3 detik untuk mendeteksi konfirmasi pembayaran, menimbulkan lonjakan beban CPU dan koneksi database.
   - *Penyebab*: Frontend mengimplementasikan interval polling berkala alih-alih mengandalkan arsitektur berbasis event (*event-driven*).
   - *Pencegahan*: Dilarang keras melakukan polling klien (`apps/web/AGENTS.md:50`). Komunikasi status tagihan dan saldo dompet disalurkan secara eksklusif via Server-Sent Events (SSE) `/invoices/events` (`apps/api/src/routes/wallet.ts:145-202`) dan `/admin/invoices/events` (`apps/api/src/routes/wallet.ts:299-356`). Klien Next.js hanya menginvalidasi query cache saat menerima pesan `invoice_updated` (`apps/web/components/app-workspace.tsx:65-98`).

5. **Lockup Kueri Pembacaan Akibat Penanganan Kedaluwarsa Tagihan Sinkron**:
   - *Gejala*: Kueri pengambilan daftar invoice `GET /invoices` atau `GET /customer/coin` mengalami timeout saat sistem mendeteksi ratusan tagihan yang kedaluwarsa secara bersamaan.
   - *Penyebab*: Mengeksekusi penulisan transaksi kedaluwarsa (`updateMany`) secara sinkron di tengah alur pembacaan kueri GET pengguna.
   - *Pencegahan*: Proses kedaluwarsa dipisahkan secara terisolasi (*decoupled*) melalui scheduler interval latar belakang `startInvoiceExpirationScheduler` (`apps/api/src/wallet/service.ts:207-234`) dan pemicu lazy non-blocking `triggerLazyAutoExpire` (`apps/api/src/wallet/service.ts:189-195`) dengan pendinginan 30 detik via `setImmediate`. Kueri baca admin menyaring kedaluwarsa secara virtual via filter SQL tanpa write transaction sinkron (`apps/api/src/wallet/service.ts:258-276`).

6. **Poin Tertahan Permanen Akibat Kegagalan Eksekusi Worker AI Tanpa Release**:
   - *Gejala*: Saldo *held* pengguna bertambah terus sementara saldo *available* berkurang, padahal antrean pekerjaan AI sudah tidak berjalan.
   - *Penyebab*: Worker eksekusi AI mengalami kegagalan tak terduga (*crash* / OOM) sebelum sempat memanggil `releaseJob`.
   - *Pencegahan*: Rekonsiliasi berkala dilakukan pada pekerjaan AI berstatus gagal atau terhenti dengan memanggil `releaseJob({ userId, jobId, amount })` (`packages/wallet/src/ledger.ts:225-257`) untuk membatalkan entri hold menjadi `void` dan mengembalikan kuota koin pengguna ke saldo *available*.

7. **Celah Eksploitasi Saldo via Otomasi Kompensasi pada Formulir Bantuan Pengguna**:
   - *Gejala*: Penyerang mengirim tiket pengaduan berulang via `/customer/support` dengan harapan memicu auto-refund atau manipulasi saldo instan.
   - *Penyebab*: Pengikatan logika mutasi kredit atau rollback transaksi secara otomatis pada handler pesan bantuan.
   - *Pencegahan*: Larangan keras menyematkan automasi kompensasi saldo pada formulir aduan pengguna (`/customer/support`). Seluruh tiket bantuan kategori billing atau generate murni diteruskan via email terenkripsi SSL Hostinger (`apps/api/src/mail/smtp.ts:168-177, 290-355`) tanpa menyentuh tabel `Wallet` atau `LedgerEntry` (Zero-Touch Financial Shield, `apps/api/src/auth/service.ts:1932-1996`). Penyesuaian saldo hanya dapat dilakukan secara manual dan terkurasi oleh administrator berwenang melalui `/admin/topup/poin/:userId` (`apps/api/src/admin/service.ts:666-704`).

---

## Riwayat RCA

Berikut adalah arsip dokumen insiden dan investigasi teknis terkait domain Dompet Koin & Ledger:

- [[../../rca/RCA-2026-10-09-DANA-REFUND-AND-CANCEL-INQUIRY.md|RCA: Kendala Pengujian Sandbox DOKU / DANA SNAP API: Refund Order & Cancel Order]]
  - *File Dokumen*: `docs/rca/RCA-2026-10-09-DANA-REFUND-AND-CANCEL-INQUIRY.md`
  - *Tanggal Kejadian*: 09 Oktober 2026.
  - *Akar Masalah*: Skenario pembatalan (*cancel order*) dan pengembalian dana (*refund order*) pada pengujian sandbox payment gateway mengembalikan error penolakan transaksi, yang menuntut pemisahan tegas antara status invoice lunas (`paid`) yang tidak boleh dibatalkan secara sepihak dan mekanisme pembatalan invoice terbuka (`unpaid`) berproteksi status.
  - *Solusi & Mitigasi*: Menegakkan invariant pada `cancelInvoiceForUser` (`apps/api/src/wallet/service.ts:634-636`) dan `cancelInvoiceForAdmin` (`apps/api/src/wallet/service.ts:686-688`) yang melarang mutasi pembatalan pada tagihan berstatus `paid` (melempar `INVOICE_NOT_PAYABLE`), serta merancang arsitektur mutasi tipe `refund` pada ledger untuk pengembalian dana resmi.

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
2. Periksa log Fastify backend untuk konfirmasi penerbitan pesan `publishInvoiceEvent` (`apps/api/src/wallet/service.ts:32-51`) dan pengiriman denyut jantung `:ping` setiap 15 detik (`apps/api/src/routes/wallet.ts:187-193`).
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
2. Verifikasi apakah fungsi `autoExpireInvoices()` (`apps/api/src/wallet/service.ts:170-184`) atau interval scheduler berjalan normal dengan memeriksa log `wallet.invoices_auto_expired`.
