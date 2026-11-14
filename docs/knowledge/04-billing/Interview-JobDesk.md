---
feature: billing
guardian: guardian-billing
doc_type: interview
source_commit: cb5f3d9
updated: 2026-10-23
tags: [guardian/billing, doc/interview]
---

> [!WARNING] Diekstrak dari commit cb5f3d9. Perubahan payment/wallet yang belum di-commit di main saat 2026-10-23 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Job Desk & Wawancara Domain: Dompet Koin & Ledger (Billing)

Tanggal: 2026-10-23 · Penanggung Jawab: guardian-billing

## Ringkasan Job Desk

- Bertanggung jawab penuh atas integritas dompet pengguna (*user wallet*), saldo koin (*available* dan *held*), serta buku besar mutasi transaksi (*double-entry-inspired ledger*) berbasis PostgreSQL (`packages/wallet/src/ledger.ts:32-63`, `prisma/schema.prisma:140-148`, `prisma/schema.prisma:240-258`).
- Menyediakan endpoint pembacaan saldo dompet pengguna `GET /customer/coin` (`apps/api/src/routes/wallet.ts:122-128`) yang mengembalikan saldo riil `available` (poin bersih yang dapat digunakan) dan `held` (poin yang sedang ditahan untuk antrean job aktif) tanpa bergantung pada data stale.
- Menyediakan endpoint pembacaan riwayat mutasi koin `GET /customer/coin/ledger` (`apps/api/src/routes/wallet.ts:130-139`, `apps/api/src/wallet/service.ts:718-745`) dengan paginasi server-side sesuai standar ADR 0018 (`docs/adr/0018-server-side-pagination-sorting-filtering.md:1-50`).
- Mengoperasikan siklus hidup penahanan dan pemotongan poin untuk pemrosesan AI (ADR 0008: `docs/adr/0008-credits-hold.md:1-16`):
  - **Hold saat submit**: menahan poin via `holdForJob` (`packages/wallet/src/ledger.ts:177-189`) dengan status `pending` dan kunci `hold:<jobId>`.
  - **Capture saat sukses**: memindahkan hold menjadi `void` dan mencatat entri pemotongan `capture` berstatus `posted` via `captureJob` (`packages/wallet/src/ledger.ts:191-223`).
  - **Release saat gagal**: membatalkan hold menjadi `void` dan mencatat entri `release` berstatus `posted` via `releaseJob` (`packages/wallet/src/ledger.ts:225-257`) agar saldo available pengguna kembali utuh.
- Mengimplementasikan agregasi saldo mutlak di sisi database via SQL SUM (`computeBalance` di `packages/wallet/src/ledger.ts:32-63`) yang menjumlahkan entri `posted` (`topup`, `refund`, `adjust` dikurangi `capture`) lalu mengurangkan `pending hold`, serta menjamin proteksi konkurensi lewat *pessimistic row locking* `SELECT "userId" FROM "Wallet" WHERE "userId" = ... FOR UPDATE` (`packages/wallet/src/ledger.ts:127`, `packages/wallet/src/ledger.ts:208`, `packages/wallet/src/ledger.ts:241`, `apps/api/src/wallet/service.ts:526`).
- Mengelola daftar tagihan (*invoices*) pengguna dan rincian detailnya (`GET /invoices` di `apps/api/src/routes/wallet.ts:219-227`, `GET /invoices/:id` di `apps/api/src/routes/wallet.ts:229-238`, `apps/api/src/wallet/service.ts:140-168`) dengan paginasi server-side (`docs/adr/0018-server-side-pagination-sorting-filtering.md:1-50`).
- Menangani pembatalan tagihan baik dari sisi pelanggan (`POST /invoices/:id/cancel` & `POST /customer/invoices/:id/cancel` di `apps/api/src/routes/wallet.ts:275-297`, `apps/api/src/wallet/service.ts:628-678`) maupun administrator (`POST /admin/invoices/:id/cancel` di `apps/api/src/routes/wallet.ts:446-456`, `apps/api/src/wallet/service.ts:680-716`), dengan validasi ketat melarang pembatalan pada tagihan yang telah lunas (`paid`) atau kedaluwarsa (`expired`).
- Mengoperasikan mekanisme kedaluwarsa tagihan otomatis (*auto-expire*): mendeteksi tagihan `unpaid` yang melewati `gatewayExpiredAt` (default `10` menit untuk pembayaran online via `onlineExpiryMinutes`) atau batas kedaluwarsa transfer manual via `manualExpiryMinutes` (default `60` menit) dari `AppSetting` (`payment_settings`), dieksekusi via `autoExpireInvoices` (`apps/api/src/wallet/service.ts:248-296`), dipicu secara *decoupled* non-blocking melalui `triggerLazyAutoExpire` (`apps/api/src/wallet/service.ts:301-308`) dan scheduler interval latar belakang `startInvoiceExpirationScheduler` (`apps/api/src/wallet/service.ts:320-347`) dengan siaran `publishInvoiceEvent` SSE seketika.
- Mengoperasikan kanal siaran realtime Server-Sent Events (SSE) `/invoices/events` untuk pelanggan (`apps/api/src/routes/wallet.ts:145-202`) dan `/admin/invoices/events` untuk administrator (`apps/api/src/routes/wallet.ts:299-356`) melalui Redis Multiplexer (`apps/api/src/routes/wallet.ts:178-185`, `apps/api/src/wallet/service.ts:32-51`), serta menegakkan larangan mutlak terhadap polling klien berulang (`apps/web/AGENTS.md:50`, `apps/web/components/app-workspace.tsx:65-98`).
- Mengelola kurasi verifikasi tagihan manual administratif pada dashboard `/admin`:
  - Menampilkan antrean kurasi dengan paginasi server-side `GET /admin/invoices` (`apps/api/src/routes/wallet.ts:364-395`, `apps/api/src/wallet/service.ts:237-347`).
  - Menampilkan ringkasan notifikasi kurasi `GET /admin/notifications` (`apps/api/src/routes/wallet.ts:358-362`, `apps/api/src/wallet/service.ts:349-403`).
  - Menampilkan metadata bukti transfer `GET /admin/invoices/:id/proof` (`apps/api/src/routes/wallet.ts:397-406`, `apps/api/src/wallet/service.ts:487-498`) dan stream berkas privat inline `GET /admin/invoices/:id/file` (`apps/api/src/routes/wallet.ts:408-421`, `apps/api/src/wallet/service.ts:500-510`).
  - Persetujuan kurasi `POST /admin/invoices/:id/approve` (`apps/api/src/routes/wallet.ts:423-432`, `apps/api/src/wallet/service.ts:512-594`) yang mencatat mutasi ledger `topup`, memperbarui status menjadi `paid`, mengaudit tindakan, dan menyiarkan event SSE.
  - Penolakan kurasi `POST /admin/invoices/:id/reject` (`apps/api/src/routes/wallet.ts:434-444`, `apps/api/src/wallet/service.ts:596-626`) disertai alasan wajib (*reason*).
  - Pengecekan status gateway `GET /admin/invoices/:id/payment-status` (`apps/api/src/routes/payment.ts:203-220`, `apps/api/src/wallet/payment.ts:419-514`).
- Menyediakan penyesuaian saldo manual oleh admin `POST /admin/topup/poin/:userId` (`apps/api/src/routes/admin.ts:408-425`, `apps/api/src/admin/service.ts:666-704`, `packages/wallet/src/ledger.ts:97-166`) dengan audit trail lengkap dan proteksi idempotensi.
- Mengelola antarmuka pengguna pada rute `/app/billing` (`apps/web/app/app/billing/page.tsx:1-17`, `apps/web/views/app/billing/billing-view.tsx:1-159`), rute `/app/usage` (`apps/web/app/app/usage/page.tsx:1-12`, `apps/web/views/app/usage/usage-view.tsx:1-13`), serta dashboard admin `/admin` (`apps/web/app/admin/page.tsx:1-156`, `apps/web/views/admin/admin-home-view.tsx:1-59`, `apps/web/views/admin/components/admin-inbox.tsx:1-350`).

---

## Interview

### Q1: Tanggung jawab utama (1 kalimat)
> Apa mandat tunggal dari fitur ini di dalam sistem?

Dompet Koin & Ledger (Billing) bertanggung jawab penuh atas integritas finansial internal aplikasi: mengelola saldo koin pengguna (*available* dan *held*), mencatat seluruh mutasi debet/kredit pada buku besar (*ledger*) berbasis agregasi SQL SUM ber-pessimistic locking, mengelola siklus hidup tagihan (*invoice*) dan kedaluwarsa otomatis, menyelenggarakan kanal realtime SSE bebas polling, memfasilitasi kurasi persetujuan/penolakan/pembatalan tagihan oleh admin, serta menyediakan antarmuka penagihan dan riwayat transaksi pengguna.
*Bukti:* `packages/wallet/src/ledger.ts:32-63`, `apps/api/src/routes/wallet.ts:122-128`, `apps/api/src/wallet/service.ts:512-594`, dan `docs/adr/0008-credits-hold.md:1-16`.

### Q2: Halaman yang dipegang
> Rute halaman apa saja yang secara penuh dimiliki oleh fitur ini?

- `/app/billing` — Halaman ringkasan dompet koin pengguna, kartu saldo (tersedia dan tertahan), tombol cepat top-up, serta tabel riwayat mutasi kredit/debit lengkap dengan modal rincian task (`apps/web/app/app/billing/page.tsx:1-17`, `apps/web/views/app/billing/billing-view.tsx:1-159`, `apps/web/views/app/billing/components/credit-history.tsx:1-280`).
- `/app/usage` — Halaman eksplorasi riwayat pemakaian koin dan statistik konsumsi layanan (`apps/web/app/app/usage/page.tsx:1-12`, `apps/web/views/app/usage/usage-view.tsx:1-13`).
- `/admin` — Halaman beranda operasional administrator (Admin Inbox) yang berfungsi sebagai pusat kurasi verifikasi bukti transfer invoice manual, inspeksi status transaksi pembayaran terbuka, penolakan/pembatalan tagihan, serta pemantauan notifikasi realtime (`apps/web/app/admin/page.tsx:1-156`, `apps/web/views/admin/admin-home-view.tsx:1-59`, `apps/web/views/admin/components/admin-inbox.tsx:1-350`).
*Bukti:* `docs/knowledge/00-MOC.md:55-57`.

### Q3: Hook/controller
> Hook React atau controller frontend apa saja yang menjadi tumpuan logika pada halaman domain ini?

- `useWallet` — Hook pembaca saldo koin pengguna dari `/api/wallet` (`/customer/coin`) dengan konfigurasi `staleTime: 0`, `refetchOnMount: "always"`, dan integrasi cache invalidation TanStack Query (`apps/web/hooks/use-wallet.ts:1-44`).
- `BillingPageView` — Controller tampilan penagihan yang memisahkan kueri saldo dompet (`staleTime: 30_000`) dari kueri mutasi ledger per halaman, sehingga pergantian halaman riwayat kredit tidak memicu pemanggilan ulang saldo (`apps/web/views/app/billing/billing-view.tsx:50-70`).
- `CreditHistory` — Controller tabel mutasi koin yang memetakan jenis entri ledger (`topup`, `capture`, `release`, `refund`, `adjust`, `hold`), menyediakan pemformatan tanggal, paginasi terikat URL, serta membuka modal detail tugas AI (`apps/web/views/app/billing/components/credit-history.tsx:39-75`).
- `AdminInbox` — Controller utama kurasi admin pada `/admin` yang mengelola tab kurasi (`kurasi`, `open`, `canceled`, `all`), langganan stream SSE `/api/admin/invoices/events`, preview bukti transfer gambar/PDF, dialog konfirmasi persetujuan, modal penolakan ber-alasan, modal pembatalan tagihan, dan ekspor CSV (`apps/web/views/admin/components/admin-inbox.tsx:60-150`).
- `useAppWorkspace` SSE Listener — Handler global pada workspace aplikasi yang memantau kanal SSE `/api/invoices/events` dan secara otomatis menginvalidasi `queryKeys.wallet()`, `queryKeys.billingLedger()`, dan `queryKeys.orderInvoices()` saat menerima event `invoice_updated` tanpa polling (`apps/web/components/app-workspace.tsx:65-98`).

### Q4: Komponen & UI view
> Komponen UI dan view utama apa saja yang menyusun antarmuka fitur ini?

- `BillingPageView` (`apps/web/views/app/billing/billing-view.tsx:1-159`): Menampilkan header judul, kartu saldo koin aktif (*available*) dan koin tertahan (*held*), tombol CTA "Top Up Koin" ke `/app/order`, dan membungkus `CreditHistory`.
- `CreditHistory` (`apps/web/views/app/billing/components/credit-history.tsx:1-280`): Tabel responsif riwayat mutasi kredit dengan kolom tanggal, jenis mutasi (Top Up, Task Creation, Refund), nominal perubahan koin (`+X` hijau atau `-X` merah), serta tombol aksi "View Task" untuk mutasi yang berelasi dengan `jobId`.
- `TaskDetailModal` (`apps/web/views/app/billing/components/task-detail-modal.tsx:1-200`): Modal rincian pengerjaan tugas AI saat pengguna mengklik item riwayat mutasi, menampilkan prompt, model, status eksekusi, serta aset hasil generasi dengan mengonsumsi `GET /api/generate/:id` dari domain `generate`.
- `UsagePageView` (`apps/web/views/app/usage/usage-view.tsx:1-13`): View penampung grafik dan metrik analitik penggunaan koin.
- `AdminHomeView` (`apps/web/views/admin/admin-home-view.tsx:1-59`): Shell antarmuka beranda admin yang memeriksa sesi admin (`AdminLoginForm`) dan memuat `AdminInbox`.
- `AdminInbox` (`apps/web/views/admin/components/admin-inbox.tsx:1-350`): Komponen kerja operasional admin berisi kartu statistik notifikasi, tab penyaringan tagihan, tabel data dengan paginasi server-side, kontrol aksi cepat (Setujui, Tolak, Batalkan, Cek Payment Status), dan modal preview berkas bukti transfer.

### Q5: Endpoint Fastify backend
> Endpoint API apa saja yang secara eksklusif dimiliki oleh domain Billing?

- `GET /customer/coin` (alias `/api/wallet`): Mengambil saldo terkini `available` dan `held` via agregasi SQL SUM (`apps/api/src/routes/wallet.ts:122-128`).
- `GET /customer/coin/ledger` (alias `/api/wallet/ledger`): Mengambil daftar entri ledger koin milik pengguna terautentikasi dengan paginasi server-side (`apps/api/src/routes/wallet.ts:130-139`, `apps/api/src/wallet/service.ts:718-745`).
- `GET /invoices` (alias `/api/invoices`): Mengambil daftar tagihan milik pengguna dengan paginasi server-side (`apps/api/src/routes/wallet.ts:219-227`, `apps/api/src/wallet/service.ts:146-168`).
- `GET /invoices/:id` (alias `/api/invoices/:id`): Mengambil rincian spesifik sebuah tagihan milik pengguna (`apps/api/src/routes/wallet.ts:229-238`, `apps/api/src/wallet/service.ts:140-144`).
- `POST /invoices/:id/cancel` & `POST /customer/invoices/:id/cancel` (alias `/api/invoices/:id/cancel`): Membatalkan tagihan oleh pelanggan dengan verifikasi kepemilikan dan pencegahan status `paid`/`expired` (`apps/api/src/routes/wallet.ts:275-297`, `apps/api/src/wallet/service.ts:628-678`).
- `GET /invoices/events` (alias `/api/invoices/events`): Kanal streaming realtime SSE untuk pembaruan status invoice dan saldo koin pelanggan via Redis channel `invoice-events:<userId>` (`apps/api/src/routes/wallet.ts:145-202`).
- `GET /admin/invoices/events` (alias `/api/admin/invoices/events`): Kanal streaming realtime SSE untuk seluruh pembaruan invoice bagi operator admin via Redis channel `invoice-events:all` (`apps/api/src/routes/wallet.ts:299-356`).
- `GET /admin/notifications` (alias `/api/admin/notifications`): Mengambil jumlah tagihan menunggu kurasi (`pendingCount`) dan tagihan terbuka (`openCount`) beserta maksimal 50 item terbaru masing-masing antrean (`apps/api/src/routes/wallet.ts:358-362`, `apps/api/src/wallet/service.ts:349-403`).
- `GET /admin/invoices` (alias `/api/admin/invoices`): Mengambil daftar tagihan seluruh sistem dengan dukungan paginasi, pengurutan, pencarian `q`, dan penyaringan status server-side (`apps/api/src/routes/wallet.ts:364-395`, `apps/api/src/wallet/service.ts:237-347`).
- `GET /admin/invoices/:id/proof` (alias `/api/admin/invoices/:id/proof`): Menghasilkan signed URL atau kunci objek bukti transfer untuk inspeksi kurator (`apps/api/src/routes/wallet.ts:397-406`, `apps/api/src/wallet/service.ts:487-498`).
- `GET /admin/invoices/:id/file` (alias `/api/admin/invoices/:id/file`): Mengalirkan (*stream*) bita mentah berkas bukti transfer secara privat dengan header MIME inline untuk preview modal admin (`apps/api/src/routes/wallet.ts:408-421`, `apps/api/src/wallet/service.ts:500-510`).
- `POST /admin/invoices/:id/approve` (alias `/api/admin/invoices/:id/approve`): Mengeksekusi persetujuan kurasi, mengkreditkan poin via ledger, memperbarui status invoice ke `paid`, mencatat audit log, dan mempublikasikan event SSE (`apps/api/src/routes/wallet.ts:423-432`, `apps/api/src/wallet/service.ts:512-594`).
- `POST /admin/invoices/:id/reject` (alias `/api/admin/invoices/:id/reject`): Menolak tagihan menunggu kurasi dengan catatan review wajib (`apps/api/src/routes/wallet.ts:434-444`, `apps/api/src/wallet/service.ts:596-626`).
- `POST /admin/invoices/:id/cancel` (alias `/api/admin/invoices/:id/cancel`): Membatalkan tagihan oleh admin dengan alasan audit (`apps/api/src/routes/wallet.ts:446-456`, `apps/api/src/wallet/service.ts:680-716`).
- `GET /admin/invoices/:id/payment-status` (alias `/api/admin/invoices/:id/payment-status`): Memeriksa status transaksi pembayaran terkini langsung ke payment gateway pihak ketiga (`apps/api/src/routes/payment.ts:203-220`, `apps/api/src/wallet/payment.ts:419-514`).
- `POST /admin/topup/poin/:userId` (alias `/api/admin/users/:id/wallet/adjust`): Menyesuaikan saldo koin pengguna secara manual oleh admin dengan proteksi idempotensi dan pencatatan audit log mutlak (`apps/api/src/routes/admin.ts:408-425`, `apps/api/src/admin/service.ts:666-704`, `packages/wallet/src/ledger.ts:97-166`).

### Q6: State & Data Store
> Model Prisma, tabel database, serta cache/state apa saja yang dikelola langsung?

- Model `Wallet` (`prisma/schema.prisma:140-148`): Menyimpan `userId`, `availableCached` (hanya cache proyeksi; bukan sumber kebenaran utama), `version` (optimistic version counter), dan `updatedAt`.
- Model `LedgerEntry` (`prisma/schema.prisma:240-258`): Sumber kebenaran mutlak seluruh mutasi koin. Menyimpan `userId`, `type` (`topup`, `hold`, `capture`, `release`, `refund`, `adjust`), `status` (`pending`, `posted`, `void`), `amount`, `idempotencyKey` (unik), `jobId`, `invoiceId`, `reason`, `createdByUserId`, dan indeks komposit `@@index([userId, createdAt])`.
- Model `Invoice` (`prisma/schema.prisma:260-295`): Menyimpan rekaman tagihan lengkap: `userId`, `amountIdr`, `points`, `status` (`unpaid`, `awaiting_review`, `paid`, `rejected`, `expired`, `canceled`), `uniqueCode`, `proofStorageKey`, `proofContentType`, `proofBytes`, `proofSubmittedAt`, `reviewNote`, `reviewedAt`, `reviewedByAdminId`, `paidAt`, `paidByAdminId`, gateway metadata, dan indeks kinerja `@@index([status, createdAt])`, `@@index([userId, createdAt])`, `@@index([status, proofSubmittedAt])`, `@@index([status, gatewayExpiredAt])`.
- Model `AuditLog` (`prisma/schema.prisma:320-333`): Menyimpan jejak rekam tindakan finansial dan administratif (`invoice.approved`, `invoice.rejected`, `invoice.canceled`, `invoice.admin_canceled`, `wallet.adjusted`).
- Redis Multiplexer & Pub/Sub: Channel `invoice-events:<userId>` dan `invoice-events:all` untuk menyiarkan event invoice realtime tanpa polling (`apps/api/src/lib/redis-multiplexer.ts:1-101`, `apps/api/src/wallet/service.ts:32-51`).

### Q7: Boundary & Non-Tanggung-Jawab
> Batasan apa yang secara tegas berada di luar kewenangan domain Billing?

- **Pembuatan Invoice Baru & Katalog Paket**: Domain billing **TIDAK** membuat invoice baru dari checkout (`POST /invoices`) dan tidak mengelola harga paket koin publik maupun fallback paket statis. Seluruh proses pembuatan invoice baru, pemilihan metode pembayaran, dan inisiasi sesi gateway dimiliki secara eksklusif oleh domain `order` (`apps/api/src/routes/wallet.ts:204-217`, `apps/api/src/wallet/service.ts:94-138`).
- **Penerimaan Bukti Transfer Awal**: Validasi multipart berkas bukti transfer awal dari pengguna (`POST /invoices/:id/proof`) dan penempatan berkas ke object storage dilakukan oleh domain `order` (`apps/api/src/routes/wallet.ts:240-273`, `apps/api/src/wallet/service.ts:405-470`). Domain billing menerima invoice yang sudah berstatus `awaiting_review` untuk dikurasi.
- **Eksekusi Webhook Payment Gateway**: Validasi tanda tangan kriptografis webhook pihak ketiga (Midtrans, Xendit, DANA, DOKU) ditangani oleh domain `order` (`apps/api/src/routes/payment.ts:243-497`). Namun, pemanggilan mutasi kredit ledger yang dihasilkan berkoordinasi langsung dengan kontrak `LedgerEntry` milik billing.
- **Eksekusi Worker Generasi AI**: Domain billing tidak mengeksekusi inferensi AI dan tidak menentukan kapan sebuah pekerjaan gagal/sukses. Domain billing hanya menerima panggilan fungsi ledger (`holdForJob`, `captureJob`, `releaseJob`) dari domain `generate` (`packages/wallet/src/ledger.ts:177-257`).
- **Autentikasi & Akun**: Manajemen sesi login, kata sandi, dan OTP dimiliki oleh domain `auth` (`apps/api/src/routes/auth.ts:1-450`).

### Q8: Dependensi hulu/hilir
> Komponen apa yang menyuplai data ke fitur ini, dan komponen apa yang mengonsumsinya?

- **Hulu (Upstream Providers)**:
  - Domain `order`: Menyuplai rekaman invoice berstatus `awaiting_review` melalui unggahan bukti transfer (`POST /invoices/:id/proof`), serta memicu pelunasan invoice via webhook payment gateway (`apps/api/src/wallet/payment.ts:281-414`).
  - Domain `generate`: Mengonsumsi pemeriksaan kecukupan saldo `assertEnoughPoints` (`packages/wallet/src/ledger.ts:259-263`) dan memanggil siklus ledger `holdForJob` saat submit job, `captureJob` saat worker sukses, serta `releaseJob` saat worker gagal (`packages/wallet/src/ledger.ts:177-257`).
  - Database PostgreSQL & Redis: Menyediakan persistensi tabel ACID dan pub/sub event bus streaming.
- **Hilir (Downstream Consumers)**:
  - Antarmuka Pelanggan (`apps/web/views/app/billing/billing-view.tsx:1-159` & `apps/web/hooks/use-wallet.ts:1-44`): Mengonsumsi `GET /customer/coin` dan `GET /customer/coin/ledger`.
  - Halaman Pembuatan Gambar & Studio (`apps/web/hooks/use-generate-studio.ts:25-35`): Membaca saldo dompet aktif untuk memvalidasi ketersediaan koin sebelum mengizinkan klik submit generasi AI.
  - Halaman Pesanan Pengguna (`apps/web/views/app/order/order-view.tsx:65-95`): Mengonsumsi daftar invoice `GET /invoices` dan saldo koin `GET /customer/coin`.
  - Detail Pengguna Admin (`apps/web/views/admin/users/components/user-detail.tsx:55-70`): Mengonsumsi endpoint penyesuaian saldo manual `POST /admin/topup/poin/:userId`.
  - Dashboard Admin Kurasi (`apps/web/views/admin/components/admin-inbox.tsx:1-350`): Mengonsumsi daftar invoice admin, preview bukti, aksi persetujuan/penolakan, dan SSE admin events.

### Q9: Proteksi & Integritas
> Mekanisme pengamanan data, idempotensi, transaksi ACID, dan pencegahan kecurangan apa yang ditegakkan?

- **Agregasi SQL SUM sebagai Sumber Kebenaran Tunggal**: Saldo pengguna tidak pernah dihitung dari kolom tunggal yang mudah drift atau rentan desinkronisasi. Saldo koin dihitung secara on-demand via `computeBalance` (`packages/wallet/src/ledger.ts:32-63`) yang menjumlahkan mutasi tipe `topup`, `refund`, dan `adjust` dikurangi `capture` untuk status `posted`, lalu dikurangkan dengan total `hold` berstatus `pending`.
- **Pessimistic Row Locking (`FOR UPDATE`)**: Seluruh mutasi dompet (`adjustWallet`, `approveInvoice`, `captureJob`, `releaseJob`) menjalankan kueri raw SQL `SELECT "userId" FROM "Wallet" WHERE "userId" = $userId FOR UPDATE` di dalam transaksi database serial (`packages/wallet/src/ledger.ts:127`, `packages/wallet/src/ledger.ts:208`, `packages/wallet/src/ledger.ts:241`, `apps/api/src/wallet/service.ts:526`). Hal ini mencegah *race condition* penarikan ganda atau modifikasi saldo konkuren secara mutlak.
- **Kunci Idempotensi Mutlak**:
  - Penyesuaian saldo admin: `adjust:<userId>:<clientKey>` (`packages/wallet/src/ledger.ts:11-13`).
  - Pelunasan persetujuan tagihan: `topup:<invoiceId>` (`apps/api/src/wallet/service.ts:544-554`).
  - Penahanan job: `hold:<jobId>` (`packages/wallet/src/ledger.ts:187`).
  - Pemotongan sukses job: `capture:<jobId>` (`packages/wallet/src/ledger.ts:202`).
  - Pengembalian gagal job: `release:<jobId>` (`packages/wallet/src/ledger.ts:236`).
  Jika operasi dengan kunci idempotensi yang sama diterima kembali (termasuk pelanggaran unique constraint Postgres `P2002`), sistem mengembalikan rekaman yang telah ada secara aman tanpa menduplikasi kredit/debit koin.
- **Integritas Penolakan & Pembatalan Tagihan**: Tagihan yang sudah berstatus `paid` secara tegas tidak dapat dibatalkan atau ditolak (`apps/api/src/wallet/service.ts:515`, `apps/api/src/wallet/service.ts:634`, `apps/api/src/wallet/service.ts:686`), melempar error `INVOICE_NOT_PAYABLE` (`C001`). Tagihan yang telah kedaluwarsa (`expired`) juga ditolak untuk pembatalan pelanggan (`apps/api/src/wallet/service.ts:646-654`).
- **Verifikasi Alasan Wajib**: Penolakan kurasi oleh admin mewajibkan alasan teks minimal 3 karakter untuk menjaga auditabilitas perlakuan pelanggan (`apps/api/src/wallet/service.ts:597-600`).

### Q10: Audit Log & Observabilitas
> Bagaimana setiap aksi finansial dan administratif dicatat serta dipantau?

- **Pencatatan AuditLog Terstruktur**: Setiap tindakan perubahan status finansial dicatat ke tabel `AuditLog` (`prisma/schema.prisma:320-333`) mencakup `actorId`, `action`, `target`, `ip`, dan metadata JSON:
  - `invoice.approved`: Mencatat admin penilai dan nominal poin yang dikreditkan (`apps/api/src/wallet/service.ts:555-563`).
  - `invoice.rejected`: Mencatat admin penolak dan alasan penolakan (`apps/api/src/wallet/service.ts:619-625`).
  - `invoice.canceled`: Mencatat pembatalan mandiri oleh pengguna beserta alasan (`apps/api/src/wallet/service.ts:664-675`).
  - `invoice.admin_canceled`: Mencatat pembatalan tagihan oleh operator admin (`apps/api/src/wallet/service.ts:703-713`).
  - `wallet.adjusted`: Mencatat penyesuaian saldo manual admin beserta ledgerId dan alasan penyesuaian (`apps/api/src/admin/service.ts:678-687`).
- **Aktivitas Pengguna Non-Blocking**: Persetujuan tagihan mencatat aktivitas pengguna `billing.invoice_paid` via `recordUserActivity` (`apps/api/src/wallet/service.ts:568-580`, `apps/api/src/activity/service.ts:16-49`) secara asinkron tanpa memblokir alur utama.
- **Metrik Notifikasi Admin**: Endpoint `GET /admin/notifications` (`apps/api/src/wallet/service.ts:349-403`) menyediakan visibilitas seketika mengenai ukuran antrean review yang tertunda (`pendingCount`) dan antrean tagihan terbuka (`openCount`).

### Q11: Penanganan Kegagalan & Fallback
> Apa yang terjadi saat database lambat, sambungan Redis terputus, atau invoice kedaluwarsa?

- **Redis SSE Disconnection & Multiplexer Fallback**: Jika layanan Redis tidak tersedia saat koneksi SSE diinisiasi, endpoint SSE mengirim pesan event awal `connected` dan mengakhiri stream secara anggun (`apps/api/src/routes/wallet.ts:155-159`, `apps/api/src/routes/wallet.ts:309-313`). Klien React memiliki mekanisme penanganan `onerror` yang melakukan rekoneksi otomatis setiap 5 detik tanpa membuat aplikasi crash (`apps/web/components/app-workspace.tsx:84-88`).
- **Pembersihan Koneksi Menggantung (Zombie SSE)**: Endpoint SSE Fastify mengirimkan denyut jantung berkala (`:ping\n\n`) setiap 15 detik dan mendengarkan event socket close `req.raw.on("close")` untuk membersihkan langganan multiplexer dan mencegah kebocoran memori server (`apps/api/src/routes/wallet.ts:187-200`, `apps/api/src/routes/wallet.ts:341-354`).
- **Auto-Expire Tagihan Terisolasi**: Proses kedaluwarsa tagihan tidak pernah menyandera request pembacaan data. Pemanggilan `triggerLazyAutoExpire` didelegasikan ke `setImmediate` dengan jeda peredam (*cooldown*) 30 detik (`apps/api/src/wallet/service.ts:189-195`), sementara scheduler latar belakang `startInvoiceExpirationScheduler` mengeksekusi pemeriksaan berkala secara unref timer (`apps/api/src/wallet/service.ts:207-234`).
- **Penanganan Konflik Transaksi (P2002)**: Jika terjadi tabrakan transaksi konkuren pada pembentukan entri ledger atau persetujuan tagihan, blok `catch` secara transparan menangkap kode `P2002` Prisma dan mengembalikan entri yang telah berhasil dibuat sebelumnya (`packages/wallet/src/ledger.ts:157-164`, `apps/api/src/wallet/service.ts:585-591`).

### Q12: Evolusi & Utang Teknis
> Apa kompromi desain saat ini dan rencana peningkatan arsitektur ke depan?

- **Penyelarasan Kolom `availableCached`**: Saat ini kolom `availableCached` pada tabel `Wallet` diperbarui via `refreshWalletCache` pasca-transaksi mutasi (`packages/wallet/src/ledger.ts:168-175`). Walaupun kalkulasi saldo selalu berbasis SQL SUM pada entri ledger, ke depan cache ini dapat dieksploitasi untuk kueri pembacaan read-heavy tingkat tinggi dengan penerapan cache invalidation Redis global.
- **Dukungan Pengembalian Dana Terotomatisasi (Automated Refunds)**: Skenario kegagalan gateway saat ini memerlukan penanganan penyesuaian koin admin atau refund manual (seperti dianalisis pada `docs/rca/RCA-2026-10-09-DANA-REFUND-AND-CANCEL-INQUIRY.md:1-50`). Integrasi otomatisasi API refund gateway langsung ke ledger tipe `refund` direncanakan pada rilis mendatang.
- **Paginasi Server-Side Mutasi Ledger**: Paginasi tabel mutasi riwayat kredit saat ini mengadopsi limit 10–100 per halaman (`docs/adr/0018-server-side-pagination-sorting-filtering.md:1-50`). Seiring jutaan mutasi generasi AI, transisi ke *keyset-based / cursor-based pagination* berbasis `(createdAt, id)` dapat diterapkan untuk menjaga performa indeks komposit PostgreSQL tetap optimal.
