---
feature: billing
guardian: guardian-billing
doc_type: modules
source_commit: cb5f3d9
updated: 2026-10-23
tags: [guardian/billing, doc/modules]
---

> [!WARNING] Diekstrak dari commit cb5f3d9. Perubahan payment/wallet yang belum di-commit di main saat 2026-10-23 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Modul & Endpoint: Dompet Koin & Ledger (Billing)

Dokumen ini memetakan seluruh modul antarmuka pengguna, komponen, hook, controller, endpoint API Fastify/BFF, modul internal package, fungsi penjadwal backend, dan model Prisma yang dimiliki maupun dikonsumsi oleh domain Dompet Koin & Ledger (`guardian-billing`).

---

## Halaman

Daftar rute halaman Next.js yang menjadi kepemilikan penuh `guardian-billing`:

| Route | Entry File | View Komponen | Owner | Konsumen | Deskripsi |
|---|---|---|---|---|---|
| `/app/billing` | `apps/web/app/app/billing/page.tsx:1-17` | `BillingPageView` (`apps/web/views/app/billing/billing-view.tsx:1-159`) | billing | generate, order | Halaman saldo koin pengguna (*available* dan *held*), tombol CTA top-up, dan tabel riwayat mutasi kredit/debit lengkap |
| `/app/usage` | `apps/web/app/app/usage/page.tsx:1-12` | `UsagePageView` (`apps/web/views/app/usage/usage-view.tsx:1-13`) | billing | generate | Halaman analitik dan visualisasi statistik konsumsi koin untuk fitur generasi AI |
| `/admin` | `apps/web/app/admin/page.tsx:1-156` | `AdminHomeView` (`apps/web/views/admin/admin-home-view.tsx:1-59`) | billing | order | Beranda operasional administrator (Admin Inbox) untuk kurasi bukti transfer, inspeksi status transaksi, dan audit notifikasi |

Komponen antarmuka pendukung:
- `CreditHistory`: Komponen tabel riwayat mutasi buku besar koin pengguna dengan penanda visual warna kredit/debit dan tombol navigasi detail tugas (`apps/web/views/app/billing/components/credit-history.tsx:1-280`).
- `TaskDetailModal`: Modal dialog rincian eksekusi tugas generasi AI yang ditautkan dari riwayat mutasi buku besar (`apps/web/views/app/billing/components/task-detail-modal.tsx:1-200`).
- `AdminInbox`: Panel kerja kurator verifikasi bukti transfer manual, dialog persetujuan/penolakan ber-alasan, pembatalan pesanan admin, dan monitoring SSE (`apps/web/views/admin/components/admin-inbox.tsx:1-350`).
- `AdminLoginForm`: Komponen formulir autentikasi kredensial administrator saat belum memegang sesi aktif (`apps/web/views/admin/components/admin-login-form.tsx:1-42`).
- `AdminPageShell`: Komponen pembungkus tata letak navigasi halaman admin (`apps/web/views/admin/components/admin-page-shell.tsx:1-35`).

---

## Hook & Controller

Controller logika di sisi klien sesuai ketentuan arsitektur ADR 0013:

- `useWallet` (`apps/web/hooks/use-wallet.ts:1-44`):
  - Mengambil saldo koin terkini via `GET /api/wallet` (`/customer/coin`) (`apps/web/hooks/use-wallet.ts:16-29`).
  - Menegakkan `staleTime: 0`, `refetchOnMount: "always"`, dan penyegaran *on-demand* pasca mutasi.
  - Mengembalikan objek reaktif `{ available, held, isLoading, isFetching, refetch }` (`apps/web/hooks/use-wallet.ts:32-41`).
- `BillingPageView` Controller (`apps/web/views/app/billing/billing-view.tsx:35-85`):
  - Memisahkan kueri saldo dompet (`staleTime: 30_000`) dari kueri mutasi buku besar per halaman (`page`).
  - Mengisolasi pergantian halaman tabel sehingga navigasi halaman riwayat tidak memicu kueri saldo dompet ulang.
  - Melakukan sinkronisasi parameter halaman URL browser (`window.history.replaceState`) sesuai standar ADR 0018 (`docs/adr/0018-server-side-pagination-sorting-filtering.md:1-50`).
- `CreditHistory` Controller (`apps/web/views/app/billing/components/credit-history.tsx:75-130`):
  - Mengelola *state* modal task detail saat baris mutasi bertipe tugas AI dipilih.
  - Memanggil `GET /api/generate/:id` untuk menyajikan preview prompt, status, dan output gambar/video task.
- `AdminInbox` Controller (`apps/web/views/admin/components/admin-inbox.tsx:60-150`):
  - Mengelola tab antrean (`kurasi`, `open`, `canceled`, `all`).
  - Berlangganan streaming realtime admin `EventSource("/api/admin/invoices/events")` (`apps/web/views/admin/components/admin-inbox.tsx:95-125`).
  - Mengatur aksi kurasi approve, reject, cancel, dan pengecekan status payment gateway pihak ketiga.
- Global App Workspace SSE Listener (`apps/web/components/app-workspace.tsx:65-98`):
  - Mendengarkan event SSE `invoice_updated` pada kanal `/api/invoices/events` untuk menginvalidasi `queryKeys.wallet()` dan `queryKeys.billingLedger()` secara seketika (*zero client polling*).

---

## Endpoint (owner)

Seluruh endpoint backend Fastify dan BFF Next.js yang dimiliki secara mutlak oleh `guardian-billing`:

| Method | Endpoint (BFF / Frontend) | Endpoint (Backend Fastify) | Handler / Service | Konsumen | Deskripsi |
|---|---|---|---|---|---|
| `GET` | `/api/wallet` | `/customer/coin` | `apps/api/src/routes/wallet.ts:122-128` | generate, order | Mengambil saldo koin pengguna (*available* dan *held*) via agregasi SQL SUM mutlak |
| `GET` | `/api/wallet/ledger` | `/customer/coin/ledger` | `apps/api/src/routes/wallet.ts:130-139` | - | Mengambil riwayat mutasi buku besar koin pengguna dengan paginasi server-side |
| `GET` | `/api/invoices` | `/invoices` | `apps/api/src/routes/wallet.ts:219-227` | order | Mengambil daftar tagihan milik pengguna terautentikasi dengan paginasi server-side |
| `GET` | `/api/invoices/:id` | `/invoices/:id` | `apps/api/src/routes/wallet.ts:229-238` | - | Mengambil rincian detail sebuah tagihan pengguna |
| `POST` | `/api/invoices/:id/cancel` | `/invoices/:id/cancel` | `apps/api/src/routes/wallet.ts:275-285` | order | Pembatalan tagihan oleh pengguna dengan validasi kepemilikan dan proteksi paid/expired |
| `POST` | `/api/customer/invoices/:id/cancel` | `/customer/invoices/:id/cancel` | `apps/api/src/routes/wallet.ts:287-297` | order | Alias rute pembatalan tagihan pelanggan untuk kompatibilitas klien seluler/eksternal |
| `GET` | `/api/invoices/events` | `/invoices/events` | `apps/api/src/routes/wallet.ts:145-202` | order | Kanal streaming Server-Sent Events (SSE) realtime invoice pengguna via Redis channel |
| `GET` | `/api/admin/invoices/events` | `/admin/invoices/events` | `apps/api/src/routes/wallet.ts:299-356` | - | Kanal streaming Server-Sent Events (SSE) realtime seluruh invoice untuk operator admin |
| `GET` | `/api/admin/notifications` | `/admin/notifications` | `apps/api/src/routes/wallet.ts:358-362` | - | Mengambil metrik antrean tagihan kurasi (`pendingCount`) dan terbuka (`openCount`) |
| `GET` | `/api/admin/invoices` | `/admin/invoices` | `apps/api/src/routes/wallet.ts:364-395` | - | Mengambil daftar invoice admin dengan paginasi, filter status, sort, dan pencarian `q` |
| `GET` | `/api/admin/invoices/:id/proof` | `/admin/invoices/:id/proof` | `apps/api/src/routes/wallet.ts:397-406` | - | Menghasilkan metadata dan signed URL bukti transfer manual untuk kurator |
| `GET` | `/api/admin/invoices/:id/file` | `/admin/invoices/:id/file` | `apps/api/src/routes/wallet.ts:408-421` | - | Mengalirkan berkas bita mentah bukti transfer dengan header MIME inline untuk preview |
| `POST` | `/api/admin/invoices/:id/approve` | `/admin/invoices/:id/approve` | `apps/api/src/routes/wallet.ts:423-432` | - | Menyetujui tagihan transfer manual, mengkreditkan koin via ledger, dan menyiarkan SSE |
| `POST` | `/api/admin/invoices/:id/reject` | `/admin/invoices/:id/reject` | `apps/api/src/routes/wallet.ts:434-444` | - | Menolak tagihan menunggu kurasi disertai catatan penolakan wajib |
| `POST` | `/api/admin/invoices/:id/cancel` | `/admin/invoices/:id/cancel` | `apps/api/src/routes/wallet.ts:446-456` | - | Membatalkan tagihan oleh operator admin dengan pencatatan audit log mutlak |
| `GET` | `/api/admin/invoices/:id/payment-status` | `/admin/invoices/:id/payment-status` | `apps/api/src/routes/payment.ts:203-220` | - | Memeriksa status transaksi pembayaran terkini langsung ke payment gateway pihak ketiga |
| `POST` | `/api/admin/users/:id/wallet/adjust` | `/admin/topup/poin/:userId` | `apps/api/src/routes/admin.ts:408-425` | auth | Menyesuaikan saldo koin pengguna secara manual oleh admin dengan proteksi idempotensi |

---

## Endpoint yang Dikonsumsi (owner lain)

Daftar endpoint dari domain lain yang dikonsumsi oleh fitur atau komponen tampilan milik Billing:

| Endpoint | Owner | Rujukan Konsumsi | Kegunaan |
|---|---|---|---|
| `GET /api/generate/:id` (`/customer/generated/:id`) | `generate` | `apps/web/views/app/billing/components/credit-history.tsx:108` & `apps/web/views/app/billing/components/task-detail-modal.tsx:35` | Mengambil detail prompt, model, dan aset gambar/video untuk tugas AI yang berelasi dengan mutasi koin |
| `POST /invoices` | `order` | `apps/api/src/routes/wallet.ts:204-217` | Pembuatan invoice baru dari proses checkout paket koin |
| `POST /invoices/:id/pay` | `order` | `apps/api/src/routes/payment.ts:111-172` | Inisiasi sesi pembayaran gateway online |
| `POST /invoices/:id/proof` | `order` | `apps/api/src/routes/wallet.ts:240-273` | Unggahan awal berkas bukti transfer manual sebelum diserahterimakan ke antrean kurasi billing |

---

## BE-only

Rutin internal backend, cron/scheduler, dan utilitas mutasi buku besar yang tidak memiliki pasangan antarmuka pengguna langsung:

- `autoExpireInvoices` (`apps/api/src/wallet/service.ts:170-184`): Kueri mutasi massal database untuk menandai tagihan `unpaid` yang telah melampaui `gatewayExpiredAt` atau batas transfer manual 24 jam menjadi `expired`.
- `triggerLazyAutoExpire` (`apps/api/src/wallet/service.ts:189-195`): Trigger kedaluwarsa non-blocking dengan jeda pendinginan 30 detik (`LAZY_EXPIRE_COOLDOWN_MS`) via `setImmediate`.
- `startInvoiceExpirationScheduler` (`apps/api/src/wallet/service.ts:207-234`): Penjadwal interval latar belakang yang berjalan setiap 60 detik secara unref timer.
- `publishInvoiceEvent` (`apps/api/src/wallet/service.ts:32-51`): Utilitas penerbitan notifikasi ke Redis Pub/Sub multiplexer.
- `computeBalance` (`packages/wallet/src/ledger.ts:32-63`): Mesin kalkulasi saldo koin melalui agregasi SQL SUM ber-filter status posted dan hold pending.
- `holdForJob` (`packages/wallet/src/ledger.ts:177-189`): Penahanan saldo koin untuk antrean tugas AI.
- `captureJob` (`packages/wallet/src/ledger.ts:191-223`): Pemotongan koin permanen ber-pessimistic lock saat tugas AI selesai sukses.
- `releaseJob` (`packages/wallet/src/ledger.ts:225-257`): Pembatalan penahanan koin ber-pessimistic lock saat tugas AI mengalami kegagalan.

---

## Modul Backend/Worker/Package

Komponen paket bersama dan modul infrastruktur pendukung:

- `packages/wallet` (`packages/wallet/src/ledger.ts:1-263`): Paket inti manajemen buku besar, perhitungan saldo, penahanan koin, pemotongan, pengembalian, serta penyesuaian manual admin.
- `apps/api/src/wallet/service.ts` (`apps/api/src/wallet/service.ts:1-839`): Layanan domain penagihan mencakup pembacaan invoice, kurasi approve/reject/cancel, pengelolaan bukti transfer, dan scheduler kedaluwarsa.
- `apps/api/src/admin/service.ts` (`apps/api/src/admin/service.ts:666-704`): Layanan administratif untuk penyesuaian dompet manual dan audit trail.
- `apps/api/src/lib/redis-multiplexer.ts` (`apps/api/src/lib/redis-multiplexer.ts:1-101`): Multiplexer koneksi Redis subscriber untuk mendistribusikan aliran event SSE ke klien dan admin secara efisien.

---

## Data (Prisma model)

Entitas model basis data PostgreSQL yang dikelola dan berelasi erat dengan domain Billing:

- `Wallet` (`prisma/schema.prisma:140-148`): Model dompet pengguna yang menyimpan `availableCached` dan penghitung `version`. Digunakan sebagai target penguncian baris pesimistik (*pessimistic row lock* `FOR UPDATE`).
- `LedgerEntry` (`prisma/schema.prisma:240-258`): Entri mutasi buku besar mutlak yang menyimpan `userId`, `type` (`topup`, `hold`, `capture`, `release`, `refund`, `adjust`), `status` (`pending`, `posted`, `void`), `amount`, `idempotencyKey`, `jobId`, dan `invoiceId`.
- `Invoice` (`prisma/schema.prisma:260-295`): Model rekaman tagihan yang memuat `status` (`unpaid`, `awaiting_review`, `paid`, `rejected`, `expired`, `canceled`), `uniqueCode`, `amountIdr`, `points`, berkas bukti transfer, dan metadata kurasi admin.
- `AuditLog` (`prisma/schema.prisma:320-333`): Model pencatatan log audit administratif untuk seluruh aksi finansial (`invoice.approved`, `invoice.rejected`, `invoice.canceled`, `invoice.admin_canceled`, `wallet.adjusted`).
