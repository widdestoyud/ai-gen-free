---
feature: order
guardian: guardian-order
doc_type: journey
source_commit: cb5f3d9
updated: 2026-10-23
tags: [guardian/order, doc/journey]
---

> [!WARNING] Diekstrak dari commit cb5f3d9. Perubahan payment/wallet yang belum di-commit di main saat 2026-10-23 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Alur Perjalanan Pengguna (Journey Flow): Katalog Paket & Pembayaran (Order)

Dokumen ini mendefinisikan alur perjalanan (*journey flow*) inti domain Katalog Paket & Pembayaran (`guardian-order`), mencakup pembelian paket koin online, pembayaran transfer manual beserta unggahan bukti dan serah terima ke tim billing, penanganan transaksi gagal atau kedaluwarsa, mitigasi checkout tanpa login (*unauthenticated checkout login loop*), serta sinkronisasi katalog ketika administrator mengubah paket koin.

---

## Journey 1: Pembelian Paket Koin Online (Pilih Paket → Checkout → Gateway → Webhook → Sukses)

Alur ketika pengguna terautentikasi memilih paket koin dari halaman order atau checkout, backend membuat invoice baru dengan nominal server-side, menginisiasi sesi payment gateway (Midtrans Snap / Xendit / DANA), pengguna menyelesaikan transaksi di payment gateway, dan notifikasi webhook diverifikasi untuk mencatat kredit koin.

### Diagram Alur Interaksi (Journey 1)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna Terautentikasi
  participant Web as Next.js Web (/app/order atau /checkout)
  participant Hook as usePayment (apps/web)
  participant API as Fastify Backend (apps/api)
  participant Cat as Catalog Service (apps/api)
  participant Registry as GatewayRegistry (apps/api)
  participant Gateway as Payment Gateway (Midtrans/Xendit/DANA)
  participant DB as PostgreSQL (Prisma)
  participant Bill as Billing Domain (Ledger & Wallet)

  User->>Web: Pilih paket koin (klik "Beli Sekarang")
  Web->>API: POST /api/invoices { packageId }
  API->>Cat: findPackage(packageId)
  Cat-->>API: Data paket valid (amountIdr & points strictly server)
  API->>DB: prisma.invoice.create({ status: "unpaid", amountIdr, points, uniqueCode })
  DB-->>API: Invoice tersimpan
  API-->>Web: 200 OK { id, uniqueCode, amountIdr, points }

  Web->>Hook: initiatePayment({ invoiceId, driver })
  Hook->>API: POST /api/invoices/:id/pay { driver: "midtrans" }
  API->>Registry: get(driver) -> MidtransSnapGateway
  API->>Gateway: createPayment(invoiceNumber, amount, customerDetails)
  Gateway-->>API: { tokenId, paymentUrl, expiredDate }
  API->>DB: prisma.invoice.update({ gatewayToken, gatewayPaymentUrl, gatewayExpiredAt })
  API-->>Hook: 200 OK { tokenId, paymentUrl, expiredAt }
  Hook->>Web: Render Snap Popup / Redirect ke Gateway

  User->>Gateway: Lakukan pembayaran (Virtual Account / QRIS / E-Wallet)
  Gateway->>API: POST /api/webhooks/midtrans (Payload notifikasi + Signature)
  API->>API: verifyMidtransSignature(orderId, statusCode, grossAmount, serverKey)
  Note over API: Verifikasi signature SHA-512 constant-time
  API->>DB: Lock wallet & check idempotency (SELECT ... FOR UPDATE)
  API->>DB: prisma.invoice.update({ status: "paid", paidAt })
  API->>Bill: tx.ledgerEntry.create({ type: "topup", status: "posted", points, idempotencyKey })
  API->>DB: tx.wallet.update({ version: { increment: 1 } })
  API-->>Gateway: 200 OK { status: "OK", invoiceId }
  API->>Web: publishInvoiceEvent via SSE
  Web->>User: Navigasi ke /payment/success atau /app/order/success
```

### Rantai Langkah Telusur (Journey 1)

| Langkah | Komponen Aktor | File & Baris Bukti | Deskripsi Operasi & State Change |
|---|---|---|---|
| 1 | Client View | `apps/web/views/app/order/components/order-client.tsx:114-121` | Pengguna memilih paket koin, memicu mutasi `POST /api/invoices` dengan payload `{ packageId }`. |
| 2 | Fastify Route | `apps/api/src/routes/wallet.ts:204-217` | Route handler menerima request, memastikan otentikasi user via `requireUser(req, reply)`. |
| 3 | Package Lookup | `apps/api/src/wallet/service.ts:103-106` | Pengecekan keberadaan paket di DB/static cache via `findPackage(packageId)`; melempar error jika tidak ditemukan. |
| 4 | Invoice Creation | `apps/api/src/wallet/service.ts:110-119` | Server membuat record `Invoice` dengan status `unpaid`, nominal dan poin mengacu pada catalog server. |
| 5 | Payment Initiation Hook | `apps/web/hooks/use-payment.ts:150-195` | Frontend memanggil `POST /api/invoices/:id/pay` untuk mendapatkan sesi pembayaran online. |
| 6 | Gateway Registry & Pay | `apps/api/src/routes/payment.ts:156-166` | Backend memilih driver aktif dari `DefaultPaymentGatewayRegistry` (`apps/api/src/wallet/gateway-registry.ts:8-24`). |
| 7 | Create Gateway Session | `apps/api/src/wallet/payment.ts:106-125` | Provider gateway dipanggil (`createPayment`), menghasilkan `tokenId`, `paymentUrl`, dan `expiredDate`. |
| 8 | Update Invoice Session | `apps/api/src/wallet/payment.ts:143-153` | Metadata gateway disimpan ke tabel `Invoice` (`gatewayToken`, `gatewayPaymentUrl`, `gatewayExpiredAt`). |
| 9 | Client Snap / Redirect | `apps/web/hooks/use-payment.ts:170-190` | Script Midtrans Snap dipanggil via `window.snap.pay` atau pengguna diarahkan ke URL redirect gateway. |
| 10 | Webhook Receipt | `apps/api/src/routes/payment.ts:243-268` | Gateway mengirimkan HTTP POST webhook notification ke endpoint `/webhooks/midtrans`. |
| 11 | Signature Verification | `packages/providers-midtrans/src/signature.ts:28-58` | Verifikasi signature SHA-512 dengan perbandingan aman waktu konstan (`timingSafeEqual`). |
| 12 | Lock & Ledger Credit | `apps/api/src/wallet/payment.ts:288-353` | Transaksi atomik Prisma: lock wallet `FOR UPDATE`, pastikan idempotensi, update status `paid`, dan cetak `LedgerEntry` kredit poin. |
| 13 | Success View | `apps/web/views/payment/payment-success-view.tsx:1-120` | Pengguna dialihkan ke halaman sukses, saldo dompet disegarkan via React Query. |

---

## Journey 2: Pembayaran Transfer Manual (Transfer Manual → Unggah Bukti → Serah Terima ke Billing/Admin)

Alur ketika pengguna memilih metode transfer manual rekening/QRIS statis, melakukan transfer ke rekening bank merchant, mengunggah struk/bukti transfer melalui modal dashboard, status invoice berpindah ke `awaiting_review`, dan proses selanjutnya diserahterimakan ke tim kurasi billing/admin.

### Diagram Alur Interaksi (Journey 2)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna
  participant Web as Next.js Web (/checkout atau /app/order)
  participant API as Fastify Backend (apps/api)
  participant Cat as Catalog Service (apps/api)
  participant Storage as MinIO/S3 Storage
  participant DB as PostgreSQL (Prisma)
  participant Billing as Guardian Billing / Admin

  User->>Web: Pilih "Transfer Manual" dan paket koin
  Web->>API: POST /api/invoices { packageId, paymentMethod: "manual" }
  API->>Cat: findPackage(packageId)
  API->>DB: prisma.invoice.create({ status: "unpaid", paymentMethod: "manual" })
  DB-->>API: Invoice tersimpan dengan uniqueCode
  API-->>Web: 200 OK { id, uniqueCode, amountIdr, points }
  Web->>User: Tampilkan rekening tujuan & instruksi QRIS statis

  User->>User: Transfer dana via m-Banking / ATM
  User->>Web: Unggah berkas bukti transfer (JPEG/PNG/PDF)
  Web->>API: POST /api/invoices/:id/proof (Multipart FormData)
  API->>API: Validasi tipe MIME (ALLOWED_PROOF) & batas ukuran (<= 5MB)
  API->>Storage: storage.put(key: "proofs/{userId}/{invoiceId}", buffer)
  Storage-->>API: Bukti tersimpan
  API->>DB: prisma.invoice.update({ status: "awaiting_review", proofStorageKey, proofSubmittedAt })
  API->>DB: prisma.auditLog.create({ action: "invoice.proof_submitted" })
  API-->>Web: 200 OK { success: true, invoice }
  Web->>User: Status berubah: "Menunggu Verifikasi Admin"

  Note over API,Billing: Batas Seam: Domain Order selesai di sini
  Billing->>API: GET /admin/invoices?status=awaiting_review
  Billing->>API: POST /admin/invoices/:id/approve (Kurasi oleh billing)
```

### Rantai Langkah Telusur (Journey 2)

| Langkah | Komponen Aktor | File & Baris Bukti | Deskripsi Operasi & State Change |
|---|---|---|---|
| 1 | Checkout Manual Option | `apps/web/views/checkout/checkout-view.tsx:235-265` | Pengguna memilih tab metode transfer manual dan menekan tombol konfirmasi bayar. |
| 2 | Create Invoice Manual | `apps/api/src/wallet/service.ts:108-119` | Pembuatan invoice dengan flag `paymentMethod: "manual"`, status awal `unpaid`. |
| 3 | QRIS Instructions | `apps/api/src/wallet/catalog.ts:411-416` | Penyajian teks instruksi pembayaran QRIS beserta kode unik nominal tagihan. |
| 4 | Upload Trigger | `apps/web/views/app/order/components/order-client.tsx:187-195` | Pengguna memilih berkas bukti dari modal upload dan mengirim FormData ke `/api/invoices/:id/proof`. |
| 5 | Route Proof Handler | `apps/api/src/routes/wallet.ts:240-273` | Fastify memproses file stream `req.file()`, memeriksa otentikasi pemilik invoice. |
| 6 | MIME & Size Validation | `apps/api/src/wallet/service.ts:416-421` | Validasi whitelist berkas (`ALLOWED_PROOF`) dan batas maksimum berkas 5 MB (`MAX_PROOF_BYTES`). |
| 7 | Store Proof Object | `apps/api/src/wallet/service.ts:446-447` | Berkas diunggah ke Object Storage pada path kunci `proofs/${userId}/${invoiceId}`. |
| 8 | Transition to Awaiting | `apps/api/src/wallet/service.ts:448-460` | Status invoice diperbarui menjadi `awaiting_review`, mencatat `proofStorageKey` dan timestamp. |
| 9 | Audit Log Submission | `apps/api/src/wallet/service.ts:461-468` | Pencatatan audit log `invoice.proof_submitted` dengan metadata ukuran berkas dan MIME type. |
| 10 | Handoff to Billing | `apps/api/src/routes/wallet.ts:423-432` | Invoice berstatus `awaiting_review` siap dikurasi dan disetujui oleh admin billing (`approveInvoice`). |

---

## Journey 3: Transaksi Pembayaran Gagal / Expired

Alur ketika transaksi pembayaran online ditolak oleh payment gateway (kartu ditolak, saldo tidak cukup, dibatalkan pengguna) atau invoice melewati batas waktu pembayaran (*expired*), sehingga status diperbarui dan pengguna dipandu untuk mencoba kembali.

### Diagram Alur Interaksi (Journey 3)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna
  participant Web as Next.js Web
  participant API as Fastify Backend (apps/api)
  participant Gateway as Payment Gateway
  participant DB as PostgreSQL (Prisma)

  User->>Gateway: Membuka halaman pembayaran gateway
  alt Pembayaran Gagal / Dibatalkan
    User->>Gateway: Pembayaran dibatalkan / gagal
    Gateway->>API: POST /webhooks/:provider (status: "FAILED")
    API->>DB: prisma.invoice.update({ status: "rejected", reviewNote: "Gagal/kedaluwarsa" })
    API->>DB: prisma.auditLog.create({ action: "invoice.gateway_payment_failed" })
    API-->>Gateway: 200 OK
    Gateway->>Web: Redirect ke /payment/failed?invoice=:id
    Web->>User: Tampilkan PaymentFailedView (Bisa coba bayar lagi)
  else Batas Waktu Habis (Expired)
    Gateway->>API: POST /webhooks/:provider (status: "EXPIRE")
    API->>DB: prisma.invoice.update({ status: "expired" })
    API-->>Gateway: 200 OK
    User->>Web: Membuka link pembayaran yang sudah lewat waktu
    Web->>API: GET /invoices/:id/payment-status
    API->>DB: Cek gatewayExpiredAt < now()
    API->>DB: prisma.invoice.update({ status: "expired" })
    API-->>Web: { status: "expired" }
    Web->>User: Tampilkan PaymentExpiredView (Arahkan buat pesanan baru)
  end
```

### Rantai Langkah Telusur (Journey 3)

| Langkah | Komponen Aktor | File & Baris Bukti | Deskripsi Operasi & State Change |
|---|---|---|---|
| 1 | Gateway Webhook Failed | `apps/api/src/wallet/payment.ts:243-252` | Webhook menerima status `FAILED`, memperbarui invoice menjadi `rejected` agar dapat dicoba kembali (*re-attempt*). |
| 2 | Failure Audit Log | `apps/api/src/wallet/payment.ts:253-259` | Sistem mencatat audit log `invoice.gateway_payment_failed` dengan rincian payment channel dan gateway. |
| 3 | Redirect to Failed View | `apps/web/views/payment/payment-failed-view.tsx:1-120` | Klien diarahkan ke `/payment/failed`, menampilkan alasan kegagalan dan tombol retry. |
| 4 | Auto Expire Check | `apps/api/src/wallet/payment.ts:63-82` | Pengecekan saat inisiasi/cek status: jika `gatewayExpiredAt < now()`, invoice ditandai `expired`. |
| 5 | Background Auto-Expire | `apps/api/src/wallet/service.ts:170-220` | Mekanisme `autoExpireInvoices()` yang menandai invoice manual dan online yang melampaui batas waktu. |
| 6 | Redirect to Expired View | `apps/web/views/payment/payment-expired-view.tsx:1-120` | Klien diarahkan ke `/payment/expired`, melarang pembayaran ulang dan meminta pembuatan order baru. |

---

## Journey 4: Checkout Pengunjung Tanpa Login (Unauthenticated Checkout Login Loop Fix)

Alur ketika pengunjung belum login memilih paket koin dari halaman harga (`/#pricing`), diarahkan ke `/checkout`, menekan tombol bayar, sistem menampilkan modal masuk, pengguna login atau mendaftar, cache profil React Query diinvalidasi seketika, dan proses pembayaran dilanjutkan secara otomatis tanpa memicu loop dialog login berulang.

### Diagram Alur Interaksi (Journey 4)

```mermaid
sequenceDiagram
  autonumber
  actor Visitor as Pengunjung (Non-Login)
  participant Land as Landing / Pricing (/#pricing)
  participant Check as CheckoutView (apps/web)
  participant HookLogin as useLogin (apps/web)
  participant Modal as LoginModal (apps/web)
  participant API as Fastify Backend (apps/api)
  participant RQ as TanStack Query Cache

  Visitor->>Land: Klik paket harga "Pilih Paket"
  Land->>Check: Navigasi ke /checkout?packageId=starter
  Check->>RQ: Fetch customerProfile() -> data: { user: null }
  Visitor->>Check: Klik tombol "Bayar Sekarang"
  Check->>Check: Cek isAuthenticated == false
  Check->>Check: Set pendingPayRef.current = true
  Check->>Modal: login.openLogin() (Tampilkan modal masuk)

  Visitor->>Modal: Masukkan email & password, submit
  Modal->>HookLogin: submitLogin(credentials)
  HookLogin->>API: POST /api/login
  API-->>HookLogin: 200 OK (Set cookie authjs.session-token)
  
  Note over HookLogin,RQ: Perbaikan RCA: Invalidate seluruh auth query
  HookLogin->>RQ: invalidateAuthQueries([customerProfile, wallet, orderInvoices])
  HookLogin->>Modal: Tutup modal masuk (isOpen: false)
  
  RQ->>Check: Re-fetch customerProfile() -> data: { user: { id, email } }
  Check->>Check: Effect mendeteksi isAuthenticated == true && pendingPayRef.current == true
  Check->>Check: Reset pendingPayRef.current = false
  Check->>API: POST /api/invoices { packageId: "starter" }
  API-->>Check: 200 OK (Invoice dibuat)
  Check->>Check: Otomatis panggil initiatePayment(invoiceId)
  Check->>Visitor: Tampilkan Snap Modal / QRIS (Pembayaran langsung berlanjut)
```

### Rantai Langkah Telusur (Journey 4)

| Langkah | Komponen Aktor | File & Baris Bukti | Deskripsi Operasi & State Change |
|---|---|---|---|
| 1 | Landing Pricing Click | `apps/web/views/landing/landing-view.tsx:70-72` | Pengunjung memilih paket dari landing page yang meneruskan navigasi ke `/checkout?packageId=...`. |
| 2 | Initial Query Stale | `apps/web/views/checkout/checkout-view.tsx:150-180` | `CheckoutView` mendeteksi sesi kosong dari `queryKeys.customerProfile()`. |
| 3 | Pending Pay Flag | `apps/web/views/checkout/checkout-view.tsx:246-252` | Saat tombol bayar ditekan tanpa sesi, sistem menetapkan `pendingPayRef.current = true` dan membuka modal login. |
| 4 | Authentication Success | `apps/web/hooks/use-login.ts:40-75` | Pengguna berhasil masuk melalui `POST /api/login`. |
| 5 | Cache Invalidation Fix | `apps/web/hooks/use-login.ts:59-67` | Hook `useLogin` mengeksekusi `invalidateAuthQueries()` untuk menginvalidasi `customerProfile`, `wallet`, dan `orderInvoices`. |
| 6 | Auto-Resume Payment | `apps/web/views/checkout/checkout-view.tsx:210-230` | `useEffect` mendeteksi perubahan profil aktif, membaca flag `pendingPayRef.current`, dan langsung melanjutkan eksekusi `handlePay()`. |
| 7 | Seamless Checkout | `apps/web/views/checkout/checkout-view.tsx:300-340` | Transaksi invoice dibuat dan modal pembayaran gateway terbuka tanpa pengguna harus menekan tombol berulang kali. |

---

## Journey 5: Administrasi Katalog Paket (Admin Ubah Paket → Sinkronisasi Katalog)

Alur ketika administrator menambah, mengubah nominal/poin, atau menghapus paket koin pada panel `/admin/packages`, data disimpan ke database PostgreSQL, dicatat ke audit log, dan cache TanStack Query klien diinvalidasi ganda (`orderPackages` dan `catalogPackages`) agar perubahan langsung tampak pada seluruh antarmuka pelanggan.

### Diagram Alur Interaksi (Journey 5)

```mermaid
sequenceDiagram
  autonumber
  actor Admin as Administrator
  participant UI as PackagesList (/admin/packages)
  participant API as Fastify Backend (apps/api)
  participant Cat as Catalog Service (apps/api)
  participant DB as PostgreSQL (Prisma)
  participant RQ as TanStack Query Cache
  participant Client as Halaman Pengguna (/app/order & /#pricing)

  Admin->>UI: Buka form tambah/edit paket (nama, harga, poin, badge)
  Admin->>UI: Submit form paket baru (misal: "Paket Sandbox", Rp 10.000, 100 poin)
  UI->>API: POST /api/admin/packages { name, amountIdr: 10000, points: 100, active: true }
  API->>Cat: createAdminPackage(adminUserId, input)
  Cat->>DB: prisma.topupPackage.create({ name, amountIdr, points, active })
  Cat->>DB: prisma.auditLog.create({ action: "package.created", target: packageId })
  DB-->>Cat: Package record dibuat
  Cat-->>API: Data paket ter-serialisasi
  API-->>UI: 200 OK { id, name, amountIdr, points }

  Note over UI,RQ: Perbaikan RCA Cache Sync: Invalidate ganda
  UI->>RQ: invalidateQueries({ queryKey: queryKeys.orderPackages() })
  UI->>RQ: invalidateQueries({ queryKey: queryKeys.catalogPackages() })
  UI->>UI: router.refresh() & tutup modal form
  
  Client->>RQ: Ambil paket teranyar via refetchOnMount / windowFocus
  RQ->>API: GET /api/catalog/topup
  API->>Cat: listPackages()
  Cat->>DB: prisma.topupPackage.findMany({ where: { active: true } })
  DB-->>Cat: Daftar paket terupdate (termasuk paket baru Rp 10.000)
  Cat-->>API: 200 OK [packages]
  API-->>Client: Tampilkan daftar paket baru tanpa delay cache
```

### Rantai Langkah Telusur (Journey 5)

| Langkah | Komponen Aktor | File & Baris Bukti | Deskripsi Operasi & State Change |
|---|---|---|---|
| 1 | Form Submission | `apps/web/views/admin/packages/components/packages-list.tsx:135-152` | Admin mengisi form paket di `/admin/packages` dan mengirim mutasi POST/PATCH. |
| 2 | Admin Route Guard | `apps/api/src/routes/wallet.ts:464-473` | Fastify memvalidasi otentikasi role admin via `requireAdmin(req, reply)`. |
| 3 | Package Validation | `apps/api/src/wallet/catalog.ts:255-265` | Validasi input: nama wajib diisi, nominal `amountIdr > 0`, kuota `points > 0`. |
| 4 | DB Persistence | `apps/api/src/wallet/catalog.ts:272-283` | Database PostgreSQL mencatat row baru pada tabel `TopupPackage`. |
| 5 | Audit Trail | `apps/api/src/wallet/catalog.ts:285-296` | Pencatatan audit log `package.created` atau `package.updated` beserta aktor admin ID. |
| 6 | Dual Query Invalidation | `apps/web/views/admin/packages/components/packages-list.tsx:154-155` | Frontend menginvalidasi `queryKeys.orderPackages()` dan `queryKeys.catalogPackages()`. |
| 7 | Client Re-fetch | `apps/web/views/app/order/order-view.tsx:60-63` | Halaman `/app/order` memiliki konfigurasi `refetchOnMount: "always"` dan `staleTime: 5000` sehingga data selalu mutakhir. |
