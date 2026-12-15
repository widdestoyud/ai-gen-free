---
feature: order
guardian: guardian-order
doc_type: boundaries
source_commit: eae82a6
updated: 2026-10-30
tags: [guardian/order, doc/boundaries]
---

# Kapabilitas & Batasan: Katalog Paket & Pembayaran (Order)

Dokumen ini mendefinisikan batas kewenangan operasional (*capabilities & boundaries*), invariant arsitektur wajib, keputusan ADR, serta daftar penanganan kode error terstandarisasi untuk domain Katalog Paket & Pembayaran (`guardian-order`).

---

## Bisa Dilakukan

Hal-hal yang secara sah menjadi wewenang dan kapabilitas domain Katalog Paket & Pembayaran:

1. **Pengelolaan Katalog Paket Topup & Handoff Beranda**:
   - Memelihara daftar paket koin pada basis data PostgreSQL via model `TopupPackage` (`prisma/schema.prisma:352-368`).
   - Menyediakan fallback data statis aman (`TOPUP_PACKAGES`) jika basis data mengalami kendala konektivitas (`apps/api/src/wallet/catalog.ts:43-87`, `apps/api/src/wallet/catalog.ts:167-171`).
   - Menyajikan endpoint publik `GET /customer/packages` (alias `/api/catalog/topup`) untuk katalog harga (`apps/api/src/routes/wallet.ts:141-143`).
   - Melayani penyajian data paket SSR untuk seksi harga beranda `LandingPricing` (`apps/web/views/landing/components/landing-pricing.tsx:15-74`) serta handoff navigasi langsung ke alur checkout `/checkout?packageId=...` (`apps/web/views/landing/landing-view.tsx:70-72`).
   - Melayani mutasi administratif pembuatan (`createAdminPackage`), pembaruan (`updateAdminPackage`), dan penghapusan (`deleteAdminPackage`) paket koin (`apps/api/src/wallet/catalog.ts:251-409`).
2. **Pembuatan Tagihan Invoice Berintegritas Server**:
   - Menerima permohonan `POST /invoices` dari pengguna terautentikasi (`apps/api/src/routes/wallet.ts:204-217`).
   - Mengambil nominal Rupiah (`amountIdr`) dan perolehan kuota koin (`points`) secara mutlak dari server via `findPackage(packageId)` (`apps/api/src/wallet/service.ts:103-119`).
   - Menghasilkan kode unik pelacakan tagihan `uniqueCode` dengan prefix `INV-` (`apps/api/src/wallet/service.ts:107`).
3. **Orkestrasi Driver Payment Gateway (Registry Multi-Provider)**:
   - Mendaftarkan dan mengelola driver gateway (Midtrans Snap, Xendit, DANA, DOKU) melalui polimorfisme `DefaultPaymentGatewayRegistry` (`apps/api/src/wallet/gateway-registry.ts:8-60`).
   - Menginisiasi sesi pembayaran online `POST /invoices/:id/pay` untuk menerbitkan Snap token, redirect URL, dan batas kedaluwarsa sesi (`apps/api/src/routes/payment.ts:111-172`, `apps/api/src/wallet/payment.ts:31-177`).
   - Membaca status pembayaran gateway `GET /invoices/:id/payment-status` (`apps/api/src/routes/payment.ts:179-197`).
4. **Verifikasi Webhook Kriptografis Multi-Gateway**:
   - Memverifikasi signature Midtrans SHA-512 dengan perbandingan aman waktu konstan (`timingSafeEqual`) via `POST /webhooks/midtrans` (`apps/api/src/routes/payment.ts:243-291`, `packages/providers-midtrans/src/signature.ts:28-58`).
   - Memverifikasi token notifikasi Xendit `x-callback-token` secara konstan via `POST /webhooks/xendit` (`apps/api/src/routes/payment.ts:369-430`, `packages/providers-xendit/src/signature.ts:17-34`).
   - Memverifikasi tanda tangan RSA-SHA256 DANA via `POST /webhooks/dana` (`apps/api/src/routes/payment.ts:298-362`, `packages/providers-dana/src/signature.ts:35-58`).
   - Memverifikasi digest SHA-256 dan HMAC-SHA256 DOKU via `POST /webhooks/doku` (`apps/api/src/routes/payment.ts:436-497`, `packages/providers-doku/src/signature.ts:50-95`).
5. **Pelunasan Idempoten Transaksi Berhasil**:
   - Mengunci baris dompet dengan pessimistic lock `SELECT ... FOR UPDATE` dalam transaksi atomik Prisma (`apps/api/src/wallet/payment.ts:288-298`).
   - Memeriksa idempotensi melalui kunci transaksi `gateway:${invoiceId}` agar webhook berulang tidak mengkredit koin ganda (`apps/api/src/wallet/payment.ts:299-315`).
   - Memperbarui status invoice menjadi `paid` dan mencatat entri ledger topup (`apps/api/src/wallet/payment.ts:318-353`).
6. **Validasi dan Penerimaan Bukti Transfer Manual**:
   - Menerima unggahan berkas bukti transfer melalui `POST /invoices/:id/proof` (`apps/api/src/routes/wallet.ts:240-273`).
   - Memvalidasi tipe konten hanya untuk MIME type terdaftar (JPEG, PNG, WEBP, PDF) dan batas ukuran maksimum 5 MB (`apps/api/src/wallet/service.ts:416-421`).
   - Menyimpan berkas ke Object Storage pada path `proofs/${userId}/${invoiceId}` dan memperbarui status invoice ke `awaiting_review` (`apps/api/src/wallet/service.ts:446-460`).
7. **Penyelarasan Pengaturan Pembayaran Administratif**:
   - Menyediakan pembacaan dan pembaruan pengaturan metode pembayaran via `GET/PUT /admin/settings/payment` (`apps/api/src/routes/admin.ts:286-325`, `apps/api/src/admin/service.ts:35-124`).
   - Menyediakan daftar metode pembayaran publik via `GET /payment/methods` (`apps/api/src/routes/payment.ts:502-609`).

---

## Tidak Boleh Dilakukan

Batasan tegas (*strict boundaries*) yang dilarang keras dilakukan oleh domain Order:

1. **Dilarang Mempercayai Nominal Rupiah atau Poin dari Klien**:
   - Backend `POST /invoices` tidak boleh membaca `amountIdr` atau `points` dari request body klien. Nominal dan poin harus selalu diambil dari server database via `findPackage(packageId)` (`apps/api/src/wallet/service.ts:103-119`).
2. **Dilarang Melakukan Kurasi Persetujuan / Penolakan Invoice Manual**:
   - Domain Order dilarang mengeksekusi `POST /admin/invoices/:id/approve` atau `POST /admin/invoices/:id/reject`. Hak persetujuan dan penolakan bukti transfer manual adalah milik eksklusif `guardian-billing` (`apps/api/src/routes/wallet.ts:423-444`).
3. **Dilarang Mengelola Ledger Saldo Koin Pengguna Secara Mandiri**:
   - Domain Order tidak mengelola logika hold, capture, atau release saldo penggunaan koin. Mutasi kredit poin saat webhook berhasil wajib disalurkan melalui kontrak `LedgerEntry` terstandarisasi (`apps/api/src/wallet/payment.ts:342-353`).
4. **Dilarang Membuka Endpoint SSE Tanpa Wewenang Billing**:
   - Streaming event invoice `/invoices/events` dan `/admin/invoices/events` dimiliki oleh `guardian-billing` (`apps/api/src/routes/wallet.ts:145-202`, `apps/api/src/routes/wallet.ts:299-357`). Order hanya memicu event publikasi via `publishInvoiceEvent` (`apps/api/src/wallet/service.ts:32-42`).
5. **Dilarang Menerima Pembayaran pada Invoice yang Sudah Expired**:
   - Permintaan inisiasi gateway atau unggahan bukti transfer pada invoice yang telah kedaluwarsa wajib ditolak dengan kode `C001` (`INVOICE_NOT_PAYABLE`) (`apps/api/src/wallet/service.ts:433-441`, `apps/api/src/wallet/payment.ts:63-82`).
6. **Dilarang Menggunakan Perbandingan String Biasa pada Webhook Signature**:
   - Verifikasi tanda tangan webhook dilarang menggunakan operator equality biasa `===`; wajib menggunakan `crypto.timingSafeEqual` untuk mencegah kebocoran waktu (*side-channel timing attack*) (`packages/providers-midtrans/src/signature.ts:45-56`, `packages/providers-xendit/src/signature.ts:25-33`).
7. **Dilarang Mengubah State FSM Invoice Otomatis dari Keluhan Bantuan Pelanggan**:
   - Eskalasi komplain nomor invoice (`INV-XXXXXXXX`) oleh pelanggan di formulir bantuan `/app/support` dialirkan ke `support@satulabs.id` sebagai email satu arah. Sistem dilarang memicu mutasi status FSM invoice (`unpaid` -> `paid` / `failed`) atau mengubah batas kedaluwarsa invoice secara otomatis tanpa kurasi bukti bayar resmi oleh admin (`docs/architecture/TASK-20261030-CUSTOMER-SUPPORT.arch.md:32-35`).

---

## Invariant & ADR

Prinsip arsitektur dan keputusan yang wajib dijaga keutuhannya:

1. **Server-Side Truth Invariant**:
   - Integritas nominal transaksi adalah mutlak. Hanya ada satu sumber kebenaran paket: baris record `TopupPackage` di database PostgreSQL. Klien hanya mengirimkan referensi identitas paket (`packageId`).
2. **Webhook Cryptographic Integrity Invariant**:
   - Setiap gerbang webhook yang dibuka ke publik wajib dilindungi verifikasi tanda tangan kriptografis spesifik penyedia gateway (SHA-512 Midtrans, Token Xendit, RSA-SHA256 DANA, HMAC-SHA256 DOKU).
3. **Pessimistic Lock & Idempotency Key (ADR 0008)**:
   - Pelunasan pembayaran dan kredit poin wajib dibungkus dalam transaksi database atomik dengan klausa `SELECT ... FOR UPDATE` pada tabel `Wallet`. Kunci `idempotencyKey: gateway:${invoiceId}` mencegah pemrosesan ulang transaksi yang sama saat webhook dikirim berulang kali oleh gateway.
4. **Dual Cache Invalidation Invariant (ADR 0018 & RCA 2026-10-09)**:
   - Setiap operasi mutasi paket di Admin Packages wajib memanggil invalidasi ganda pada TanStack React Query: `queryKeys.orderPackages()` dan `queryKeys.catalogPackages()` (`apps/web/views/admin/packages/components/packages-list.tsx:154-155`).
5. **Auto-Resume Checkout Pasca-Login Invariant (RCA 2026-10-09)**:
   - Alur checkout pengunjung non-login wajib mempertahankan `pendingPayRef` dan mengeksekusi `invalidateAuthQueries()` pada `useLogin` agar sesi langsung aktif tanpa memicu dialog masuk berulang.
6. **Batas Transisi Status Invoice Tertutup**:
   - Status invoice bergerak mengikuti mesin status terbatas (*finite state machine*):
     - `unpaid` → `awaiting_review` (transfer manual via upload bukti).
     - `unpaid` → `paid` (pembayaran online gateway sukses).
     - `unpaid` → `rejected` (pembayaran online gateway gagal, dapat dicoba lagi).
     - `unpaid` | `rejected` → `expired` (melewati batas waktu).
     - `unpaid` → `canceled` (dibatalkan oleh pengguna/admin).

---

## Kode Error

Daftar kode error resmi domain Order dan Pembayaran (`C001`–`C007` dan kode terkait dari `packages/core/src/errors.ts:35-53`):

| Kode Error | Konstanta | Status HTTP | Kondisi Pemicu & Tindakan Solusi | Bukti Rujukan |
|---|---|---|---|---|
| `C001` | `INVOICE_NOT_PAYABLE` | 400 | Invoice sudah dibayar, dibatalkan, kedaluwarsa, atau berstatus tidak sah untuk dibayar. Pengguna harus membuat pesanan baru. | `packages/core/src/errors.ts:36`, `apps/api/src/wallet/service.ts:440`, `apps/api/src/wallet/payment.ts:58` |
| `C002` | `PROOF_REQUIRED` | 400 | Berkas bukti transfer manual tidak dilampirkan dalam request multipart. Pengguna wajib memilih berkas bukti. | `packages/core/src/errors.ts:37` |
| `C003` | `PROOF_INVALID` | 400 | Tipe berkas bukti bukan JPEG/PNG/WEBP/PDF atau ukuran berkas melampaui batas 5 MB. | `packages/core/src/errors.ts:38`, `apps/api/src/wallet/service.ts:417-420` |
| `C004` | `PAYMENT_GATEWAY_ERROR` | 400 / 502 | Gateway pembayaran tidak terkonfigurasi, nonaktif, atau menolak pembuatan sesi pembayaran. Pengguna diarahkan memakai transfer manual. | `packages/core/src/errors.ts:39`, `apps/api/src/routes/payment.ts:92-95`, `apps/api/src/wallet/payment.ts:128-131` |
| `C005` | `PAYMENT_ALREADY_PAID` | 400 | Permintaan pembayaran diajukan untuk invoice yang sudah berstatus `paid`. Sistem mengembalikan status berhasil tanpa memungut biaya ganda. | `packages/core/src/errors.ts:40`, `apps/api/src/wallet/payment.ts:52` |
| `C006` | `PAYMENT_EXPIRED` | 400 | Sesi pembayaran gateway atau batas waktu invoice telah melampaui batas kedaluwarsa. | `packages/core/src/errors.ts:41` |
| `C007` | `PAYMENT_NOTIFICATION_INVALID` | 400 | Payload notifikasi webhook atau signature kunci gateway tidak valid / gagal diverifikasi. | `packages/core/src/errors.ts:42`, `apps/api/src/wallet/payment.ts:194-197` |
| `E002` | `VALIDATION_ERROR` | 400 | Parameter masukan tidak valid (misal: nama paket kosong, nominal harga <= 0, atau `packageId` tidak dikenal). | `packages/core/src/errors.ts:49`, `apps/api/src/wallet/catalog.ts:256-264`, `apps/api/src/wallet/service.ts:105` |
| `E003` | `NOT_FOUND` | 404 | Data invoice atau paket topup dengan ID yang diminta tidak ditemukan di database. | `packages/core/src/errors.ts:50`, `apps/api/src/wallet/service.ts:142`, `apps/api/src/wallet/catalog.ts:243` |
