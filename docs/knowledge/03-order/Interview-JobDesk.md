---
feature: order
guardian: guardian-order
doc_type: interview
source_commit: cb5f3d9
updated: 2026-10-23
tags: [guardian/order, doc/interview]
---

> [!WARNING] Diekstrak dari commit cb5f3d9. Perubahan payment/wallet yang belum di-commit di main saat 2026-10-23 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Job Desk & Wawancara Domain: Katalog Paket & Pembayaran (Order)

Tanggal: 2026-10-23 · Penanggung Jawab: guardian-order

## Ringkasan Job Desk

- Mengelola katalog paket topup koin (*pricing packages*) publik dan database, menyediakan fallback statis saat database tidak dapat dijangkau (`apps/api/src/wallet/catalog.ts:43-87`, `apps/api/src/wallet/catalog.ts:157-171`), serta endpoint katalog publik `GET /customer/packages` (`apps/api/src/routes/wallet.ts:141-143`).
- Menyediakan endpoint pembuatan invoice baru `POST /invoices` yang menjamin harga dan poin dikalkulasi mutlak secara aman di sisi server via `findPackage(packageId)` tanpa mempercayai payload nominal dari klien (`apps/api/src/routes/wallet.ts:204-217`, `apps/api/src/wallet/service.ts:94-138`).
- Mengoperasikan gerbang pendaftaran driver payment gateway melalui arsitektur `DefaultPaymentGatewayRegistry` (`apps/api/src/wallet/gateway-registry.ts:8-60`) yang mendukung orkestrasi multi-driver: Midtrans Snap, Xendit, DANA, dan DOKU.
- Menyediakan inisiasi sesi pembayaran online `POST /invoices/:id/pay` untuk menerbitkan token pembayaran, URL checkout gateway, dan masa berlaku sesi kedaluwarsa (`apps/api/src/routes/payment.ts:111-172`, `apps/api/src/wallet/payment.ts:31-177`).
- Menyediakan pembacaan status pembayaran gateway `GET /invoices/:id/payment-status` untuk pengguna (`apps/api/src/routes/payment.ts:179-197`, `apps/api/src/wallet/payment.ts:419-514`) dan administrator (`apps/api/src/routes/payment.ts:203-220`), serta rincian data gateway frontend via `GET /invoices/:id/payment-info` (`apps/api/src/routes/payment.ts:226-236`, `apps/api/src/wallet/payment.ts:516-560`).
- Menerima dan memvalidasi unggahan berkas bukti pembayaran manual `POST /invoices/:id/proof` (tipe MIME JPEG, PNG, WEBP, PDF dengan batas maksimal 5 MB) sebelum menyerahkan status invoice ke `awaiting_review` untuk kurasi tim billing (`apps/api/src/routes/wallet.ts:240-273`, `apps/api/src/wallet/service.ts:405-470`).
- Mengoperasikan 4 gerbang webhook payment gateway berkeamanan tinggi dengan verifikasi signature kriptografis dan mekanisme idempotensi transaksi:
  - Webhook Midtrans `POST /webhooks/midtrans` dengan signature SHA-512 constant-time (`apps/api/src/routes/payment.ts:243-291`, `packages/providers-midtrans/src/signature.ts:28-40`).
  - Webhook DANA `POST /webhooks/dana` dengan signature RSA-SHA256 (`apps/api/src/routes/payment.ts:298-362`, `packages/providers-dana/src/signature.ts:1-58`).
  - Webhook Xendit `POST /webhooks/xendit` & `POST /webhook/xendit` dengan verifikasi `x-callback-token` constant-time (`apps/api/src/routes/payment.ts:369-430`, `packages/providers-xendit/src/signature.ts:17-34`).
  - Webhook DOKU `POST /webhooks/doku` & `POST /webhook/doku` dengan HMAC-SHA256 Non-SNAP signature (`apps/api/src/routes/payment.ts:436-497`, `packages/providers-doku/src/signature.ts:1-96`).
- Mengeksekusi pelunasan otomatis saat webhook sukses diterima: mengubah status invoice menjadi `paid`, mengunci dompet dengan `SELECT ... FOR UPDATE`, dan menerbitkan ledger entry kredit koin (`apps/api/src/wallet/payment.ts:281-414`).
- Menyediakan endpoint daftar metode pembayaran publik `GET /payment/methods` yang menyelaraskan konfigurasi online gateway dan transfer manual QRIS (`apps/api/src/routes/payment.ts:502-609`).
- Mengelola antarmuka checkout dan pesanan pengguna pada rute `/app/order` (`apps/web/app/app/order/page.tsx:1-18`), `/app/checkout` (`apps/web/app/app/checkout/page.tsx:1-4`), `/checkout` publik (`apps/web/app/checkout/page.tsx:1-24`), serta halaman hasil transaksi `/app/order/success`, `/app/order/failed`, `/payment/success`, `/payment/failed`, dan `/payment/expired` (`apps/web/app/payment/expired/page.tsx:1-20`).
- Mengelola antarmuka administrasi paket koin di `/admin/packages` (`apps/web/app/admin/packages/page.tsx:1-22`, `apps/web/views/admin/packages/components/packages-list.tsx:1-637`) dan konfigurasi metode pembayaran di `/admin/settings` (`apps/web/app/admin/settings/page.tsx:1-83`, `apps/web/views/admin/settings/components/payment-settings-form.tsx:1-213`).

---

## Interview

### Q1: Tanggung jawab utama (1 kalimat)
> Apa mandat tunggal dari fitur ini di dalam sistem?

Katalog Paket & Pembayaran (Order) bertanggung jawab penuh atas penyelenggaraan siklus pemesanan paket koin: penyediaan katalog harga terpercaya, pembuatan tagihan (*invoice*) dengan proteksi kalkulasi harga/poin strictly server-side, inisiasi transaksi gateway pembayaran online multi-provider (Midtrans Snap, Xendit, DANA, DOKU), penanganan webhook terverifikasi signature & idempoten, penerimaan unggahan bukti transfer manual, serta antarmuka checkout dan konfigurasi paket/pembayaran administratif.
*Bukti:* `apps/api/src/wallet/catalog.ts:6-19`, `apps/api/src/wallet/service.ts:94-138`, dan `apps/api/src/wallet/payment.ts:31-177`

### Q2: Halaman yang dipegang
> Rute halaman apa saja yang secara penuh dimiliki oleh fitur ini?

- `/app/order` — Halaman riwayat dan pembuatan pesanan koin bagi pengguna yang masuk (`apps/web/app/app/order/page.tsx:1-18`, `apps/web/views/app/order/order-view.tsx:1-185`).
- `/app/checkout` — Halaman redirect internal checkout aplikasi (`apps/web/app/app/checkout/page.tsx:1-4`).
- `/checkout` — Halaman checkout paket koin yang dapat diakses publik maupun pengguna masuk dengan dukungan auto-resume checkout pasca-login (`apps/web/app/checkout/page.tsx:1-24`, `apps/web/views/checkout/checkout-view.tsx:1-825`).
- `/app/order/success` & `/payment/success` — Halaman konfirmasi keberhasilan pembayaran paket koin (`apps/web/app/app/order/success/page.tsx:1-20`, `apps/web/app/payment/success/page.tsx:1-20`, `apps/web/views/payment/payment-success-view.tsx:1-272`).
- `/app/order/failed` & `/payment/failed` — Halaman pemberitahuan kegagalan transaksi pembayaran online atau penolakan gateway (`apps/web/app/app/order/failed/page.tsx:1-20`, `apps/web/app/payment/failed/page.tsx:1-20`, `apps/web/views/payment/payment-failed-view.tsx:1-198`).
- `/payment/expired` — Halaman penanganan tagihan pembayaran yang melewati batas waktu kedaluwarsa (`apps/web/app/payment/expired/page.tsx:1-20`, `apps/web/views/payment/payment-expired-view.tsx:1-201`).
- `/admin/packages` — Halaman direktori pengelolaan katalog paket topup bagi administrator (`apps/web/app/admin/packages/page.tsx:1-22`, `apps/web/views/admin/packages/components/packages-list.tsx:1-637`).
- Section Payment di `/admin/settings` — Bagian formulir pengaturan pembayaran aktif (toggle manual, pilihan gateway online, dan durasi kedaluwarsa) pada rute `/admin/settings` (`apps/web/app/admin/settings/page.tsx:1-83`, `apps/web/views/admin/settings/components/payment-settings-form.tsx:1-213`).

### Q3: Hook/controller
> Hook atau controller frontend apa yang mengatur logika pemesanan dan pembayaran?

- `usePayment` — Hook controller utama untuk pemanggilan `GET /api/payment/methods`, inisiasi pembayaran online `POST /api/invoices/:id/pay`, polling status `GET /api/invoices/:id/payment-status`, injeksi dinamis script Midtrans Snap (`ensureSnapScriptLoaded`), serta pengalihan navigasi sukses/gagal (`apps/web/hooks/use-payment.ts:1-448`).
- `CheckoutView` controller — Mengelola seleksi paket, metode pembayaran terpilih, modal instruksi QRIS manual, integrasi login/register modal untuk checkout non-login, dan auto-resume pembayaran via `pendingPayRef` (`apps/web/views/checkout/checkout-view.tsx:210-360`).
- `OrderClient` controller — Mengelola pemesanan langsung dari dashboard aplikasi (`buy(packageId)`), unggah bukti transfer manual multipart (`submitProof`), pembatalan invoice mandiri, dan integrasi modal Snap (`apps/web/views/app/order/components/order-client.tsx:114-250`).
- `PackagesList` controller — Mengelola alur CRUD paket koin admin: tambah paket baru, edit harga/poin/badge, hapus paket, toggle aktif/nonaktif, dan invalidasi query cache ganda (`apps/web/views/admin/packages/components/packages-list.tsx:140-205`).
- `PaymentSettingsForm` controller — Mengelola mutasi formulir konfigurasi pembayaran admin `PUT /api/admin/settings/payment` (`apps/web/views/admin/settings/components/payment-settings-form.tsx:60-120`).

### Q4: Komponen & UI view
> Komponen UI utama apa saja yang menyusun antarmuka domain Order?

- `CheckoutView`: Komponen halaman ringkasan checkout, rincian biaya, pilihan channel pembayaran (VA/E-Wallet/QRIS/Manual), dan ringkasan perolehan poin (`apps/web/views/checkout/checkout-view.tsx:365-825`).
- `OrderView` & `OrderClient`: Tampilan dashboard pemesanan yang menyajikan kartu pilihan paket koin, modal Snap dialog pembayaran, dialog unggah bukti transfer manual, dan tabel riwayat invoice pengguna (`apps/web/views/app/order/order-view.tsx:1-185`, `apps/web/views/app/order/components/order-client.tsx:400-850`).
- `SnapPaymentModal`: Komponen modal container untuk menampung iframe Snap Midtrans saat mode popup diaktifkan (`apps/web/views/checkout/checkout-view.tsx:29`).
- `PaymentSuccessView`, `PaymentFailedView`, `PaymentExpiredView`: Komponen presentasi visual status pembayaran pasca pengalihan dari gateway (`apps/web/views/payment/payment-success-view.tsx:1-272`, `apps/web/views/payment/payment-failed-view.tsx:1-198`, `apps/web/views/payment/payment-expired-view.tsx:1-201`).
- `AdminPackagesPageView` & `PackagesList`: Komponen tabel katalog paket di sisi admin, modal formulir pembuatan/edit paket, indikator status aktif, dan tombol aksi (`apps/web/views/admin/packages/components/packages-list.tsx:250-637`).
- `PaymentSettingsForm`: Komponen formulir pengaturan pembayaran di panel admin (`apps/web/views/admin/settings/components/payment-settings-form.tsx:1-213`).

### Q5: Endpoint Fastify backend
> Endpoint Fastify apa saja yang secara eksklusif dimiliki oleh domain Order?

- `GET /customer/packages` — Mengambil daftar paket koin aktif untuk pelanggan (`apps/api/src/routes/wallet.ts:141-143`, `apps/api/src/wallet/catalog.ts:157-171`).
- `POST /invoices` — Membuat tagihan (*invoice*) baru berdasarkan `packageId` valid (`apps/api/src/routes/wallet.ts:204-217`, `apps/api/src/wallet/service.ts:94-138`).
- `POST /invoices/:id/pay` — Menginisiasi sesi pembayaran online gateway (Midtrans Snap token / DANA / Xendit redirect URL) (`apps/api/src/routes/payment.ts:111-172`, `apps/api/src/wallet/payment.ts:31-177`).
- `GET /invoices/:id/payment-status` — Memeriksa status transaksi pembayaran gateway untuk pengguna (`apps/api/src/routes/payment.ts:179-197`, `apps/api/src/wallet/payment.ts:419-514`).
- `GET /invoices/:id/payment-info` — Mengambil data detail sesi gateway invoice yang sedang berlangsung (`apps/api/src/routes/payment.ts:226-236`, `apps/api/src/wallet/payment.ts:516-560`).
- `POST /invoices/:id/proof` — Menerima unggahan berkas bukti transfer manual pelanggan (`apps/api/src/routes/wallet.ts:240-273`, `apps/api/src/wallet/service.ts:405-470`).
- `GET /payment/methods` — Menyediakan daftar metode pembayaran publik dan status gateway aktif (`apps/api/src/routes/payment.ts:502-609`).
- `POST /webhooks/midtrans` — Menerima notifikasi webhook dari Midtrans (`apps/api/src/routes/payment.ts:243-291`).
- `POST /webhooks/dana` — Menerima Finish Notify webhook dari DANA (`apps/api/src/routes/payment.ts:298-362`).
- `POST /webhooks/xendit` & `POST /webhook/xendit` — Menerima webhook callback dari Xendit (`apps/api/src/routes/payment.ts:369-430`).
- `POST /webhooks/doku` & `POST /webhook/doku` — Menerima notifikasi pembayaran dari DOKU (`apps/api/src/routes/payment.ts:436-497`).
- `GET /admin/packages` — Mengambil seluruh daftar paket topup (termasuk nonaktif) bagi admin (`apps/api/src/routes/wallet.ts:458-462`, `apps/api/src/wallet/catalog.ts:229-235`).
- `POST /admin/packages` — Membuat paket topup baru oleh admin (`apps/api/src/routes/wallet.ts:464-473`, `apps/api/src/wallet/catalog.ts:251-299`).
- `GET /admin/packages/:id` — Mengambil detail satu paket topup admin (`apps/api/src/routes/wallet.ts:475-484`, `apps/api/src/wallet/catalog.ts:240-246`).
- `PATCH /admin/packages/:id` — Memperbarui data paket topup oleh admin (`apps/api/src/routes/wallet.ts:486-496`, `apps/api/src/wallet/catalog.ts:304-381`).
- `DELETE /admin/packages/:id` — Menghapus paket topup oleh admin (`apps/api/src/routes/wallet.ts:498-508`, `apps/api/src/wallet/catalog.ts:386-409`).
- `GET /admin/settings/payment` — Mengambil konfigurasi metode pembayaran untuk admin (`apps/api/src/routes/admin.ts:286-300`, `apps/api/src/admin/service.ts:35-66`).
- `PUT /admin/settings/payment` & `PATCH /admin/settings/payment` — Mengubah pengaturan gateway dan masa kedaluwarsa pembayaran (`apps/api/src/routes/admin.ts:301-325`, `apps/api/src/admin/service.ts:68-124`).

### Q6: State & Data Store
> Entitas database dan state client apa yang dikelola oleh domain ini?

- Model Prisma `TopupPackage` (`prisma/schema.prisma:352-368`): Menyimpan nama paket, deskripsi, harga nominal Rupiah (`amountIdr`), harga diskon coret (`originalAmountIdr`), kuota poin (`points`), status aktif, dan nomor urut tampilan (`sortOrder`).
- Model Prisma `Invoice` (`prisma/schema.prisma:253-295`): Menyimpan data transaksi pesanan pengguna (`userId`, `amountIdr`, `points`, `status`, `uniqueCode`, `paymentMethod`, `paymentGateway`, `gatewayToken`, `gatewayPaymentUrl`, `gatewayExpiredAt`, `gatewayPaymentChannel`).
- Model Prisma `AppSetting` (`prisma/schema.prisma:346-350`): Menyimpan kunci konfigurasi global pembayaran `PAYMENT_SETTINGS_KEY` (`apps/api/src/admin/service.ts:35-66`).
- React Query Keys:
  - `queryKeys.orderPackages()` — Cache katalog paket pada dashboard pesanan (`apps/web/views/app/order/order-view.tsx:54`).
  - `queryKeys.catalogPackages()` — Cache katalog paket untuk landing page dan pricing (`apps/web/views/admin/packages/components/packages-list.tsx:155`).
  - `queryKeys.orderInvoices({ page })` — Cache daftar invoice pengguna yang dipaginasi (`apps/web/views/app/order/order-view.tsx:85`).

### Q7: Boundary & Non-Tanggung-Jawab
> Batasan apa yang membatasi Order dari domain Billing dan domain lainnya?

- Domain Order bertugas **membuat invoice** (`POST /invoices`), **menginisiasi pembayaran gateway** (`POST /invoices/:id/pay`), dan **menerima bukti pembayaran** (`POST /invoices/:id/proof`).
- Domain Order **TIDAK** mengelola saldo dompet `available` dan `held` (dimiliki oleh `guardian-billing` via `packages/wallet/src/ledger.ts:1-120`).
- Domain Order **TIDAK** melakukan persetujuan kurasi manual (`POST /admin/invoices/:id/approve`), penolakan manual (`POST /admin/invoices/:id/reject`), atau streaming SSE pembaruan status (`GET /invoices/events` dan `GET /admin/invoices/events`), yang seluruhnya merupakan wewenang mutlak `guardian-billing` (`apps/api/src/routes/wallet.ts:145-202`, `apps/api/src/routes/wallet.ts:423-455`).
- Domain Order menyerahkan invoice transfer manual yang telah diunggah buktinya ke status `awaiting_review` untuk kemudian diproses verifikasinya oleh `guardian-billing` (`apps/api/src/wallet/service.ts:448-460`).

### Q8: Dependensi hulu/hilir
> Siapa saja konsumen wajib dan dependensi hulu domain Order?

- **Konsumen Wajib**:
  - `guardian-billing`: Mengonsumsi invoice yang dibuat oleh Order untuk mencatat mutasi ledger kredit poin saat pembayaran berhasil (`apps/api/src/wallet/payment.ts:342-352`), serta menampilkan riwayat tagihan invoice pada halaman penagihan (`apps/web/views/app/order/order-view.tsx:88`).
  - `guardian-home`: Mengonsumsi katalog paket publik `GET /customer/packages` untuk ditampilkan pada tabel harga beranda `/#pricing` dan `/pricing` (`apps/web/lib/server-api.ts:164-175`).
- **Dependensi Hulu**:
  - `guardian-auth`: Sesi login pengguna (`sid` cookie / NextAuth JWT) diperlukan untuk mengeksekusi `POST /invoices`, `POST /invoices/:id/pay`, dan `POST /invoices/:id/proof` (`apps/api/src/routes/payment.ts:19-47`, `apps/web/hooks/use-login.ts:59-67`).
  - Payment Gateway Providers: SDK eksternal Midtrans (`packages/providers-midtrans`), Xendit (`packages/providers-xendit`), DANA (`packages/providers-dana`), dan DOKU (`packages/providers-doku`).
  - Object Storage: Penyimpanan file bukti transfer pada bucket S3/MinIO (`apps/api/src/wallet/service.ts:446-447`).

### Q9: Proteksi & Integritas
> Bagaimana domain Order mencegah manipulasi harga, pemalsuan bukti, dan serangan ganda?

1. **Harga dan Poin Strictly Server-Side**: Klien hanya boleh mengirimkan `packageId`. Backend Fastify membaca langsung objek paket dari database atau memori aman melalui `findPackage(packageId)` (`apps/api/src/wallet/service.ts:103-119`). Parameter `amountIdr` dan `points` yang dikirim dari klien dalam body diabaikan secara mutlak.
2. **Validasi Bukti Transfer Manual**: Unggahan bukti dibatasi hanya untuk berkas bertipe MIME `image/jpeg`, `image/png`, `image/webp`, atau `application/pdf` dengan ukuran maksimal 5 MB (`apps/api/src/wallet/service.ts:416-421`).
3. **Verifikasi Signature Webhook Constant-Time**:
   - Midtrans: Formula `SHA512(order_id + status_code + gross_amount + ServerKey)` dibandingkan menggunakan `timingSafeEqual` untuk mencegah *timing attack* (`packages/providers-midtrans/src/signature.ts:28-58`).
   - Xendit: Token header `x-callback-token` divalidasi dengan `timingSafeEqual` (`packages/providers-xendit/src/signature.ts:17-34`).
   - DANA: Signature RSA-SHA256 diverifikasi terhadap public key resmi DANA (`packages/providers-dana/src/signature.ts:35-58`).
   - DOKU: Digest SHA-256 dan Signature HMAC-SHA256 diverifikasi menggunakan Secret Key merchant (`packages/providers-doku/src/signature.ts:50-95`).
4. **Idempotensi Pelunasan Transaksi**: Ketika notifikasi webhook diproses, sistem memeriksa apakah invoice sudah berstatus `paid` atau sudah memiliki `ledgerEntry` dengan kunci `idempotencyKey` spesifik (`apps/api/src/wallet/payment.ts:216-221`, `apps/api/src/wallet/payment.ts:299-315`). Database di-lock menggunakan `SELECT ... FOR UPDATE` dalam transaksi atomik Prisma (`apps/api/src/wallet/payment.ts:297`).

### Q10: Audit Log & Observabilitas
> Apa saja event audit log dan telemetri yang dicatat oleh domain Order?

- `billing.invoice_created`: Dicatat saat invoice baru berhasil dibuat (`apps/api/src/wallet/service.ts:121-132`).
- `invoice.gateway_payment_initiated`: Dicatat saat sesi pembayaran online diterbitkan oleh gateway (`apps/api/src/wallet/payment.ts:155-167`).
- `invoice.gateway_payment_success`: Dicatat saat webhook gateway melaporkan transaksi sukses (`apps/api/src/wallet/payment.ts:355-367`).
- `invoice.gateway_payment_failed`: Dicatat saat pembayaran gateway gagal atau kedaluwarsa (`apps/api/src/wallet/payment.ts:253-259`).
- `invoice.proof_submitted`: Dicatat saat pengguna berhasil mengunggah berkas bukti transfer manual (`apps/api/src/wallet/service.ts:461-468`).
- `package.created`, `package.updated`, `package.deleted`: Dicatat saat administrator melakukan perubahan pada katalog paket koin (`apps/api/src/wallet/catalog.ts:285-296`, `apps/api/src/wallet/catalog.ts:369-378`, `apps/api/src/wallet/catalog.ts:397-406`).

### Q11: Penanganan Kegagalan & Fallback
> Bagaimana sistem merespons jika basis data mati atau gateway eksternal bermasalah?

- **Database Offline / Fallback Statis**: Jika database PostgreSQL tidak dapat diakses saat mengambil katalog paket, fungsi `listPackages` dan `findPackage` otomatis jatuh ke (*fallback*) konstanta statis `TOPUP_PACKAGES` (`apps/api/src/wallet/catalog.ts:167-170`, `apps/api/src/wallet/catalog.ts:213-224`).
- **Respon Webhook Gateway Spesifik**:
  - Midtrans: Mengembalikan HTTP 200 untuk error validasi permanen agar Midtrans tidak terus melakukan *retry storm*, dan HTTP 500 hanya jika terjadi kegagalan infrastruktur internal (`apps/api/src/routes/payment.ts:277-290`).
  - DANA: Mengembalikan format JSON terstandar dengan `responseCode: "2005600"` untuk sukses/penolakan permanen dan `"5005601"` untuk retry (`apps/api/src/routes/payment.ts:338-360`).
- **Invoice Re-attempt**: Jika pembayaran gateway berstatus `FAILED`, status invoice diubah menjadi `rejected` sehingga pengguna dapat melakukan percobaan ulang pembayaran tanpa harus membuat invoice baru (`apps/api/src/wallet/payment.ts:56`, `apps/api/src/wallet/payment.ts:245-251`).

### Q12: Evolusi & Utang Teknis
> Apa saja catatan teknis dan area perbaikan yang masih perlu diperhatikan?

- **Sinkronisasi Kode Pasca-Commit cb5f3d9**: Berdasarkan WARNING di awal dokumen, perubahan pada sistem payment/wallet yang belum dimerge ke main pada 2026-10-23 harus disinkronkan kembali ke dokumen Vault ini setelah merger selesai.
- **Kepatuhan Sandbox DANA Refund & Cancel**: Pengujian refund/cancel pada environment sandbox DANA sempat terkendala error `5005801` dan `4035815` seperti tercatat pada `docs/rca/RCA-2026-10-09-DANA-REFUND-AND-CANCEL-INQUIRY.md`.
- **Invalidasi Cache Ganda**: Penambahan atau perubahan paket di Admin Packages wajib selalu menginvalidasi `orderPackages` dan `catalogPackages` secara serentak untuk mencegah terulangnya bug stale cache katalog (`docs/rca/RCA-2026-10-09-PACKAGE-CATALOG-CACHE-SYNC.md`).
- **Auto-Resume Checkout Non-Login**: Penanganan sesi checkout pengunjung tanpa login harus selalu mengandalkan `pendingPayRef` dan invalidasi profil menyeluruh pada `useLogin` (`apps/web/hooks/use-login.ts:59-67`, `docs/rca/RCA-2026-10-09-UNAUTHENTICATED-CHECKOUT-LOGIN-LOOP.md`).
