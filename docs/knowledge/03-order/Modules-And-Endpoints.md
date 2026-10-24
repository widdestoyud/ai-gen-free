---
feature: order
guardian: guardian-order
doc_type: modules
source_commit: cb5f3d9
updated: 2026-10-23
tags: [guardian/order, doc/modules]
---

> [!WARNING] Diekstrak dari commit cb5f3d9. Perubahan payment/wallet yang belum di-commit di main saat 2026-10-23 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Modul & Endpoint: Katalog Paket & Pembayaran (Order)

Dokumen ini memetakan seluruh modul, halaman antarmuka pengguna, komponen formulir dan modal, hook controller, endpoint API Fastify/BFF, modul provider gateway, dan model data Prisma yang dimiliki maupun dikonsumsi oleh domain Katalog Paket & Pembayaran (`guardian-order`).

---

## Halaman

Daftar rute halaman Next.js yang menjadi kepemilikan penuh `guardian-order`:

| Route | Entry File | View Komponen | Owner | Konsumen | Deskripsi |
|---|---|---|---|---|---|
| `/app/order` | `apps/web/app/app/order/page.tsx:1-18` | `OrderPageView` (`apps/web/views/app/order/order-view.tsx:1-185`) | order | billing | Halaman pemilihan paket koin, modal Snap, upload bukti manual, dan riwayat pesanan pelanggan |
| `/app/checkout` | `apps/web/app/app/checkout/page.tsx:1-4` | Redirect ke `/checkout` (`apps/web/app/app/checkout/page.tsx:1-4`) | order | - | Rute redirect internal checkout aplikasi menuju rute kanonik `/checkout` |
| `/checkout` | `apps/web/app/checkout/page.tsx:1-24` | `CheckoutView` (`apps/web/views/checkout/checkout-view.tsx:1-825`) | order | - | Halaman checkout publik & terautentikasi dengan auto-resume pasca login non-login |
| `/app/order/success` | `apps/web/app/app/order/success/page.tsx:1-20` | `PaymentSuccessView` (`apps/web/views/payment/payment-success-view.tsx:1-272`) | order | - | Halaman konfirmasi sukses pembayaran dari dashboard aplikasi |
| `/app/order/failed` | `apps/web/app/app/order/failed/page.tsx:1-20` | `PaymentFailedView` (`apps/web/views/payment/payment-failed-view.tsx:1-198`) | order | - | Halaman penanganan kegagalan pembayaran dari dashboard aplikasi |
| `/payment/success` | `apps/web/app/payment/success/page.tsx:1-20` | `PaymentSuccessView` (`apps/web/views/payment/payment-success-view.tsx:1-272`) | order | - | Rute publik redirect sukses pembayaran dari payment gateway eksternal |
| `/payment/failed` | `apps/web/app/payment/failed/page.tsx:1-20` | `PaymentFailedView` (`apps/web/views/payment/payment-failed-view.tsx:1-198`) | order | - | Rute publik redirect kegagalan atau pembatalan transaksi dari gateway |
| `/payment/expired` | `apps/web/app/payment/expired/page.tsx:1-20` | `PaymentExpiredView` (`apps/web/views/payment/payment-expired-view.tsx:1-201`) | order | - | Halaman informasi tagihan invoice yang telah melampaui batas kedaluwarsa |
| `/admin/packages` | `apps/web/app/admin/packages/page.tsx:1-22` | `AdminPackagesPageView` (`apps/web/views/admin/packages/components/packages-list.tsx:1-637`) | order | - | Panel admin untuk manajemen CRUD katalog paket topup koin |
| `/admin/settings` | `apps/web/app/admin/settings/page.tsx:1-83` | `AdminSettingsPageView` (`apps/web/views/admin/settings/admin-settings-view.tsx:1-27`) | order | auth, generate | Halaman pengaturan sistem (Page owner order; memuat section payment, tester-account, cooldown) |

Komponen antarmuka pendukung:
- `PaymentSettingsForm`: Formulir pengaturan metode pembayaran aktif dan TTL invoice di admin (`apps/web/views/admin/settings/components/payment-settings-form.tsx:1-213`).
- `OrderClient`: Komponen client dashboard pesanan koin (`apps/web/views/app/order/components/order-client.tsx:1-1230`).
- `SnapPaymentModal`: Container modal iframe Snap Midtrans pada halaman checkout (`apps/web/views/checkout/checkout-view.tsx:29`).
- `PackagesList`: Komponen tabel dan dialog manajemen paket koin admin (`apps/web/views/admin/packages/components/packages-list.tsx:1-637`).

---

## Hook & Controller

Controller logika di sisi klien sesuai ketentuan arsitektur ADR 0013:

- `usePayment` (`apps/web/hooks/use-payment.ts:1-448`):
  - Mengambil daftar metode pembayaran via `GET /api/payment/methods` (`apps/web/hooks/use-payment.ts:126-144`).
  - Menginisiasi pembayaran online gateway via `POST /api/invoices/:id/pay` (`apps/web/hooks/use-payment.ts:150-195`).
  - Memeriksa status transaksi pembayaran via `GET /api/invoices/:id/payment-status` (`apps/web/hooks/use-payment.ts:197-230`).
  - Memuat script Midtrans Snap secara dinamis ke dokumen DOM (`apps/web/hooks/use-payment.ts:82-108`).
  - Menangani pembatalan modal Snap dan pengalihan ke URL gateway provider lain.
- `CheckoutView` Controller (`apps/web/views/checkout/checkout-view.tsx:210-360`):
  - Menangani pemilihan metode pembayaran (Manual Transfer / Online Midtrans, Xendit, DANA, DOKU).
  - Menyimpan flag `pendingPayRef` untuk melanjutkan pembayaran otomatis pasca login pengunjung non-login.
  - Membuka modal instruksi QRIS statis di tempat tanpa me-redirect halaman.
- `OrderClient` Controller (`apps/web/views/app/order/components/order-client.tsx:114-250`):
  - Mengirim permohonan pesanan koin `buy(packageId)` via `POST /api/invoices`.
  - Mengirim unggahan berkas bukti transfer manual multipart via `POST /api/invoices/:id/proof`.
- `PackagesList` Controller (`apps/web/views/admin/packages/components/packages-list.tsx:140-205`):
  - Mengeksekusi mutasi CRUD paket topup admin.
  - Menjalankan invalidasi cache ganda (`orderPackages` dan `catalogPackages`) pasca mutasi paket.

---

## Endpoint (owner)

Seluruh endpoint Fastify backend yang dimiliki secara eksklusif oleh `guardian-order`:

| Method | Endpoint Path | BFF Next.js Proxy | Owner | Auth Guard | Deskripsi & File Handler |
|---|---|---|---|---|---|
| GET | `/customer/packages` | `/api/catalog/topup` | order | Publik | Mengambil daftar paket koin aktif (`apps/api/src/routes/wallet.ts:141-143`) |
| POST | `/invoices` | `/api/invoices` | order | User Sesi | Membuat tagihan baru dengan harga/poin server-side (`apps/api/src/routes/wallet.ts:204-217`) |
| POST | `/invoices/:id/pay` | `/api/invoices/:id/pay` | order | User Sesi | Menginisiasi transaksi online gateway (`apps/api/src/routes/payment.ts:111-172`) |
| GET | `/invoices/:id/payment-status` | `/api/invoices/:id/payment-status` | order | User Sesi | Memeriksa status pembayaran invoice gateway (`apps/api/src/routes/payment.ts:179-197`) |
| GET | `/admin/invoices/:id/payment-status` | `/api/admin/invoices/:id/payment-status` | order | Admin Sesi | Cek status pembayaran invoice gateway bagi admin (`apps/api/src/routes/payment.ts:203-220`) |
| GET | `/invoices/:id/payment-info` | `/api/invoices/:id/payment-info` | order | User Sesi | Mengambil konfigurasi token/URL gateway invoice (`apps/api/src/routes/payment.ts:226-236`) |
| POST | `/invoices/:id/proof` | `/api/invoices/:id/proof` | order | User Sesi | Menerima berkas bukti transfer manual multipart (`apps/api/src/routes/wallet.ts:240-273`) |
| GET | `/payment/methods` | `/api/payment/methods` | order | Publik | Mendapatkan daftar metode pembayaran aktif (`apps/api/src/routes/payment.ts:502-609`) |
| POST | `/webhooks/midtrans` | `/api/webhooks/midtrans` | order | Signature SHA-512 | Menerima notifikasi webhook dari Midtrans (`apps/api/src/routes/payment.ts:243-291`) |
| POST | `/webhooks/dana` | `/api/webhooks/dana` | order | Signature RSA-SHA256 | Menerima Finish Notify webhook dari DANA (`apps/api/src/routes/payment.ts:298-362`) |
| POST | `/webhooks/xendit` | `/api/webhooks/xendit` | order | Token x-callback-token | Menerima callback webhook dari Xendit (`apps/api/src/routes/payment.ts:369-430`) |
| POST | `/webhook/xendit` | `/api/webhook/xendit` | order | Token x-callback-token | Alias rute webhook Xendit (`apps/api/src/routes/payment.ts:429`) |
| POST | `/webhooks/doku` | `/api/webhooks/doku` | order | HMAC-SHA256 Non-SNAP | Menerima notifikasi pembayaran dari DOKU (`apps/api/src/routes/payment.ts:436-497`) |
| POST | `/webhook/doku` | `/api/webhook/doku` | order | HMAC-SHA256 Non-SNAP | Alias rute webhook DOKU (`apps/api/src/routes/payment.ts:496`) |
| GET | `/admin/packages` | `/api/admin/packages` | order | Admin Sesi | Mengambil seluruh katalog paket koin admin (`apps/api/src/routes/wallet.ts:458-462`) |
| POST | `/admin/packages` | `/api/admin/packages` | order | Admin Sesi | Membuat paket koin baru (`apps/api/src/routes/wallet.ts:464-473`) |
| GET | `/admin/packages/:id` | `/api/admin/packages/:id` | order | Admin Sesi | Mengambil detail satu paket koin (`apps/api/src/routes/wallet.ts:475-484`) |
| PATCH | `/admin/packages/:id` | `/api/admin/packages/:id` | order | Admin Sesi | Mengubah paket koin (`apps/api/src/routes/wallet.ts:486-496`) |
| DELETE | `/admin/packages/:id` | `/api/admin/packages/:id` | order | Admin Sesi | Menghapus paket koin (`apps/api/src/routes/wallet.ts:498-508`) |
| GET | `/admin/settings/payment` | `/api/admin/settings/payment` | order | Admin Sesi | Membaca pengaturan konfigurasi payment gateway (`apps/api/src/routes/admin.ts:286-300`) |
| PUT | `/admin/settings/payment` | `/api/admin/settings/payment` | order | Admin Sesi | Memperbarui pengaturan payment gateway (`apps/api/src/routes/admin.ts:301-325`) |
| PATCH | `/admin/settings/payment` | `/api/admin/settings/payment` | order | Admin Sesi | Alias pembaruan pengaturan payment gateway (`apps/api/src/routes/admin.ts:325`) |

---

## Endpoint yang Dikonsumsi (owner lain)

Endpoint yang dipanggil oleh tampilan atau modul Order tetapi dimiliki oleh guardian domain lain:

| Method | Endpoint Path | Owner | Dikonsumsi Oleh | Deskripsi Penggunaan |
|---|---|---|---|---|
| GET | `/api/wallet` | billing | `apps/web/views/app/order/order-view.tsx:69` | Menampilkan saldo koin `available` dan `held` di header order |
| GET | `/api/invoices` | billing | `apps/web/views/app/order/order-view.tsx:88` | Mengambil daftar riwayat invoice pengguna terpaginasi |
| GET | `/api/invoices/events` | billing | `apps/web/views/app/order/components/order-client.tsx:1-1230` | Streaming SSE untuk pembaruan status invoice secara real-time |
| POST | `/api/invoices/:id/cancel` | billing | `apps/web/views/app/order/components/order-client.tsx:241` | Membatalkan invoice mandiri oleh pengguna sebelum dibayar |
| GET | `/api/me` | auth | `apps/web/hooks/use-login.ts:61` | Memverifikasi sesi akun aktif pelanggan |
| GET/PUT | `/api/admin/settings/tester-account` | auth | `apps/web/views/admin/settings/components/tester-account-form.tsx:1-80` | Komponen section tester account pada halaman `/admin/settings` |
| GET/PUT | `/api/admin/settings/generate_cooldown_seconds` | generate | `apps/web/views/admin/settings/components/settings-form.tsx:1-50` | Komponen section jeda cooldown generate pada `/admin/settings` |

---

## BE-only

Modul dan pustaka backend internal tanpa rute HTTP publik langsung:

- `DefaultPaymentGatewayRegistry` (`apps/api/src/wallet/gateway-registry.ts:8-60`): Container abstraksi pendaftaran driver gateway pembayaran berorientasi polimorfisme (*port and adapter pattern*).
- `apps/api/src/wallet/catalog.ts:43-171`: Modul pemeliharaan seed data paket default (`DEFAULT_PACKAGES`), pencarian paket (`findPackage`), dan fallback statis.
- `apps/api/src/wallet/payment.ts:31-414`: Layanan inisiasi gateway (`initiatePayment`), verifikasi notifikasi webhook (`processPaymentNotification`), dan penyelesaian pelunasan idempoten (`processSuccessfulPayment`).
- `apps/api/src/admin/service.ts:35-124`: Layanan pembacaan dan penyimpanan konfigurasi pembayaran sistem ke tabel `AppSetting`.

---

## Modul Backend/Worker/Package

Package pustaka eksternal yang diisolasi di folder `packages/*`:

- `packages/providers-midtrans`:
  - `packages/providers-midtrans/src/midtrans-snap.ts:1-226` — Driver adapter Midtrans Snap API.
  - `packages/providers-midtrans/src/signature.ts:1-58` — Logika verifikasi SHA-512 constant-time.
- `packages/providers-xendit`:
  - `packages/providers-xendit/src/xendit-payment.ts:1-231` — Driver adapter Xendit Invoice API.
  - `packages/providers-xendit/src/signature.ts:1-34` — Verifikasi token callback Xendit constant-time.
- `packages/providers-dana`:
  - `packages/providers-dana/src/dana-payment.ts:1-233` — Driver adapter DANA SNAP API.
  - `packages/providers-dana/src/signature.ts:1-58` — Pembuatan dan verifikasi tanda tangan RSA-SHA256 DANA.
- `packages/providers-doku`:
  - `packages/providers-doku/src/doku-payment.ts:1-274` — Driver adapter DOKU Non-SNAP API.
  - `packages/providers-doku/src/signature.ts:1-96` — Verifikasi HMAC-SHA256 Non-SNAP Signature DOKU.

---

## Data (Prisma model)

Model basis data PostgreSQL yang dikelola oleh domain Order:

### 1. `TopupPackage` (`prisma/schema.prisma:352-368`)
- Menyimpan katalog paket koin:
  - `id`: CUID identifier unik paket.
  - `name`: Nama tampilan paket koin (misal: "Starter Pack").
  - `amountIdr`: Nilai nominal harga dalam Rupiah (Decimal 12,0).
  - `originalAmountIdr`: Nilai nominal harga coret/diskon promo (Decimal 12,0).
  - `points`: Jumlah kuota koin yang diperoleh pengguna (Decimal 20,0).
  - `active`: Status visibilitas publik paket (`true`/`false`).
  - `sortOrder`: Urutan tampilan paket di halaman harga.
  - `badgeText`: Label promo (misal: "PALING POPULER", "HEMAT MAKSIMAL").

### 2. `Invoice` (`prisma/schema.prisma:253-295`)
- Menyimpan tagihan pemesanan:
  - `id`: CUID identifier invoice.
  - `userId`: Relasi pemilik akun pengguna (`User`).
  - `amountIdr`: Total nominal tagihan dalam Rupiah (Decimal 20,2).
  - `points`: Total kredit koin pesanan (Decimal 20,0).
  - `status`: Enum status (`unpaid`, `awaiting_review`, `paid`, `rejected`, `expired`, `canceled`).
  - `uniqueCode`: Kode unik invoice (misal: `INV-A1B2C3D4`).
  - `paymentMethod`: Metode bayar (`manual`, `midtrans`, `xendit`, `dana`, `doku`).
  - `gatewayToken`, `gatewayPaymentUrl`, `gatewayExpiredAt`: Data sesi gateway online.
  - `proofStorageKey`, `proofContentType`, `proofBytes`: Metadata unggahan bukti manual.

### 3. `AppSetting` (`prisma/schema.prisma:346-350`)
- Menyimpan pasangan key-value konfigurasi:
  - Kunci `PAYMENT_SETTINGS_KEY`: Menyimpan konfigurasi toggle manual, gateway aktif, dan batas menit kedaluwarsa.
