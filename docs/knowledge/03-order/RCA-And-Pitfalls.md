---
feature: order
guardian: guardian-order
doc_type: rca
source_commit: 4e1cbfe
updated: 2026-11-13
tags: [guardian/order, doc/rca]
---

> [!WARNING] Diekstrak dari commit 4e1cbfe. Perubahan payment/wallet yang belum di-commit di main saat 2026-11-13 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Riwayat RCA & Pitfalls: Katalog Paket & Pembayaran (Order)

Dokumen ini mencatat potensi jebakan teknis (*known pitfalls*), rangkuman insiden akar masalah (*Root Cause Analysis*), serta panduan langkah demi langkah (*playbook*) untuk menelusuri kegagalan sistem pada domain Katalog Paket & Pembayaran (`guardian-order`).

---

## Known Pitfalls

1. **Stale Cache Katalog Paket Pasca Penambahan di Admin (`RCA-2026-10-09`)**:
   - *Gejala*: Paket koin baru yang ditambahkan atau diubah harganya di halaman `/admin/packages` tidak langsung muncul pada halaman pesanan pelanggan `/app/order` atau beranda harga `/#pricing`.
   - *Penyebab*: Mutasi paket di sisi admin sebelumnya hanya menginvalidasi satu query key atau mengandalkan refresh RSC tanpa membersihkan cache TanStack Query klien yang memiliki `staleTime` panjang.
   - *Pencegahan*: Komponen `PackagesList` (`apps/web/views/admin/packages/components/packages-list.tsx:154-155`) wajib memanggil invalidasi ganda: `queryClient.invalidateQueries({ queryKey: queryKeys.orderPackages() })` dan `queryClient.invalidateQueries({ queryKey: queryKeys.catalogPackages() })`. Halaman `/app/order` juga mengaktifkan `refetchOnMount: "always"` (`apps/web/views/app/order/order-view.tsx:61`).

2. **Perulangan Modal Masuk Pengunjung Non-Login (*Unauthenticated Checkout Login Loop*)**:
   - *Gejala*: Pengunjung anonim memilih paket di landing page dan menuju `/checkout`, menekan tombol bayar, mengisi form login hingga sukses, namun tombol bayar ditekan kembali justru memunculkan dialog masuk secara berulang (*infinite loop*).
   - *Penyebab*: Query `customerProfile` diatur dengan `staleTime: 5 menit`. Hook `useLogin` yang hanya melakukan `router.push()` tidak membersihkan cache memori React Query sehingga state `isAuthenticated` tetap bernilai `false`.
   - *Pencegahan*: Hook `useLogin` (`apps/web/hooks/use-login.ts:59-67`) mengimplementasikan `invalidateAuthQueries()` yang serentak menginvalidasi `customerProfile`, `wallet`, dan `orderInvoices`. Di sisi tampilan, `CheckoutView` (`apps/web/views/checkout/checkout-view.tsx:210-230, 246-252`) menggunakan `pendingPayRef` untuk melanjutkan proses pembayaran secara otomatis (*auto-resume*) seketika status login terkonfirmasi.

3. **Eksploitasi Manipulasi Nominal dan Kuota Poin Klien**:
   - *Gejala*: Penyerang mengirimkan permohonan pembuatan invoice dengan nominal pembayaran Rp 1.000 untuk memperoleh 10.000 poin koin.
   - *Penyebab*: Backend mempercayai parameter nominal `amountIdr` atau `points` yang disertakan dalam request body klien.
   - *Pencegahan*: Endpoint `POST /invoices` (`apps/api/src/routes/wallet.ts:208-221`) hanya menerima parameter referensi `packageId`. Backend Fastify membaca langsung objek paket terverifikasi melalui `findPackage(packageId)` di `apps/api/src/wallet/service.ts:101-126`. Nilai nominal dan poin yang dikirim klien diabaikan secara mutlak.

4. **Kredit Koin Ganda Akibat Retries Webhook Gateway Eksternal**:
   - *Gejala*: Pengguna menerima saldo koin berlipat ganda karena payment gateway mengirimkan notifikasi webhook sukses sebanyak 2–3 kali dalam rentang waktu berdekatan.
   - *Penyebab*: Ketiadaan penguncian baris database dan pemeriksaan idempotensi yang menyebabkan *race condition* eksekusi kredit poin.
   - *Pencegahan*: Pemrosesan pelunasan pada `apps/api/src/wallet/payment.ts:288-373` dibungkus dalam transaksi atomik Prisma dengan pessimistic lock `SELECT "userId" FROM "Wallet" WHERE "userId" = ${userId} FOR UPDATE`. Pengecekan entri terdahulu dilakukan pada tabel `LedgerEntry` berdasarkan kunci `idempotencyKey: gateway:${invoiceId}`. Jika sudah pernah diproses, sistem segera mengembalikan status `already_paid`.

5. **Serangan Waktu (*Timing Attack*) pada Validasi Signature Webhook**:
   - *Gejala*: Penyerang mengeksploitasi perbedaan waktu eksekusi operator perbandingan string biasa `===` untuk menebak signature kunci rahasia webhook.
   - *Penyebab*: Membandingkan tanda tangan kriptografis dengan pembanding string non-konstan.
   - *Pencegahan*: Seluruh modul gateway (`packages/providers-midtrans/src/signature.ts:28-58`, `packages/providers-xendit/src/signature.ts:17-34`, `packages/providers-dana/src/signature.ts:35-58`, `packages/providers-doku/src/signature.ts:50-95`) wajib memverifikasi token dan digest menggunakan fungsi waktu konstan `crypto.timingSafeEqual`.

6. **Penyusupan Ekstensi Berkas Palsu pada Bukti Transfer Manual**:
   - *Gejala*: Pengguna mengunggah skrip berbahaya atau file non-gambar yang disamarkan menjadi ekstensi gambar pada tagihan transfer manual.
   - *Penyebab*: Validasi berkas hanya memeriksa ekstensi nama file (*filename extension*).
   - *Pencegahan*: Endpoint `POST /invoices/:id/proof` (`apps/api/src/wallet/service.ts:473-478`) memvalidasi header MIME type berkas secara ketat terhadap himpunan whitelist (`ALLOWED_PROOF`: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`) dan membatasi ukuran maksimal 5 MB (`MAX_PROOF_BYTES`).

7. **Ketidaksesuaian Standar HTTP Status SNAP API & Canonical Path Webhook DANA (`RCA-2026-10-24`)**:
   - *Gejala*: Notifikasi *Finish Notify* dari DANA Sandbox gagal diverifikasi (*Invalid Signature*), atau webhook error mengembalikan status HTTP 200 OK alih-alih HTTP 401/404/500 sesuai standar DANA SNAP API, serta kegagalan validasi otentikasi tersamarkan menjadi respons sukses palsu (`2005600`).
   - *Penyebab*: Endpoint `POST /webhooks/dana` (`apps/api/src/routes/payment.ts:437-538`) mengembalikan status HTTP 200 saat `AuthError` dengan payload `responseCode: "2005600"` atau saat gateway tidak terkonfigurasi (`5005601`). Selain itu, `DanaPaymentProvider` (`packages/providers-dana/src/dana-payment.ts:34-173`) secara default menggunakan hardcoded path `/api/webhooks/dana` pada string kanonikal RSA-SHA256 sehingga tidak cocok dengan path penerima `/webhooks/dana`.
   - *Pencegahan*: Status HTTP wajib selaras dengan 3 digit pertama SNAP responseCode (HTTP 200 untuk `2005600`, HTTP 401 untuk `4015600`, HTTP 404 untuk `4045600`, HTTP 500 untuk `5005601`). Path kanonikal dinamis wajib diteruskan dari request aktual (`req.url`), dan raw body dipreservasi untuk kalkulasi hash SHA256.

8. **Misidentifikasi Invoice Online DOKU sebagai Transfer Manual & Race Condition SSE Inisiasi Gateway (`RCA-20261113-ORDER-01`)**:
   - *Gejala*: Invoice yang dibuat melalui DOKU Checkout (`paymentMethod: "doku"`, `paymentGateway: "doku"`) tampil di Dashboard Admin (`/admin`) dengan badge `"Manual Transfer"` dan teks `"Belum bayar — unggah bukti"`, menyembunyikan info waktu `"Sesi s/d: ..."` dan tombol `"Cek Gateway"`, serta diekspor sebagai `"Manual Transfer"` pada CSV `/app/order`.
   - *Penyebab*: Komponen `AdminInbox` (`apps/web/views/admin/components/admin-inbox.tsx:568, 594-601, 618, 686, 728, 815-817, 848`) menggunakan pengecekan biner hardcoded `const isMidtrans = item.paymentMethod === "midtrans"`; fungsi backend `statusLabel()` (`apps/api/src/wallet/service.ts:1031-1048`) selalu mengembalikan `"Belum bayar — unggah bukti"` untuk semua invoice `unpaid`; `createInvoice()` (`apps/api/src/wallet/service.ts:115-141`) mem-broadcast SSE sebelum `POST /invoices/:id/pay` selesai menginisiasi sesi DOKU sementara `initiatePayment()` (`apps/api/src/wallet/payment.ts:155-189`) tidak memanggil `publishInvoiceEvent()`; serta `initiatePayment()` (`apps/api/src/wallet/payment.ts:66-98`) meng-hardcode `INVOICE_LIFETIME_MS = 60 menit` yang menabrak `onlineExpiryMinutes = 10 menit`.
   - *Pencegahan*: Deteksi pembayaran online di `AdminInbox` dan Export CSV (`apps/web/views/app/order/components/order-client.tsx:285`) wajib mengenali multi-provider (`doku`, `midtrans`, `xendit`, `dana`, `online`) berbasis `paymentGateway`/`paymentMethod`; `statusLabel()` wajib membedakan label transaksi online vs manual; `initiatePayment()` dan `autoExpireInvoices()` (`apps/api/src/wallet/service.ts:230-241`) wajib memancarkan `publishInvoiceEvent()`; serta `availableGateways` di `apps/api/src/routes/admin.ts:293, 318` dan batas kedaluwarsa wajib diselaraskan dengan `payment_settings` (`apps/api/src/admin/service.ts:45-66`).

---

## Riwayat RCA

Berikut adalah arsip dokumen insiden dan investigasi teknis terkait domain Katalog Paket & Pembayaran:

- [[../../rca/RCA-2026-11-13-ORDER-DOKU-MANUAL-FALLBACK.md|RCA: Misidentifikasi Invoice Online DOKU sebagai Transfer Manual & Keterlambatan Status Expired 10 Menit di Dashboard Admin (INV-809D603B & INV-49B6CA5D)]]
  - *File Dokumen*: `docs/rca/RCA-2026-11-13-ORDER-DOKU-MANUAL-FALLBACK.md`
  - *Tanggal Kejadian*: 13 November 2026.
  - *Akar Masalah*: Pengecekan biner hardcoded `item.paymentMethod === "midtrans"` di `AdminInbox` (`apps/web/views/admin/components/admin-inbox.tsx:568, 728`) yang menjatuhkan transaksi `"doku"` ke cabang `"Manual Transfer"` dan menyembunyikan tombol `"Cek Gateway"` (`apps/web/views/admin/components/admin-inbox.tsx:686, 848`); serialisasi `statusLabel("unpaid")` di `apps/api/src/wallet/service.ts:1031-1048` yang meng-hardcode `"Belum bayar — unggah bukti"`; absennya `publishInvoiceEvent()` setelah inisiasi sesi DOKU di `initiatePayment()` (`apps/api/src/wallet/payment.ts:155-189`) maupun saat eksekusi `autoExpireInvoices()` (`apps/api/src/wallet/service.ts:230-241`); serta diskrepansi aturan masa kedaluwarsa antara `payment_settings.onlineExpiryMinutes` (`10 menit` di `apps/api/src/admin/service.ts:61-62`), `INVOICE_LIFETIME_MS` (`60 menit` di `apps/api/src/wallet/payment.ts:66-98`), `serializeInvoice()` (`60 menit` di `apps/api/src/wallet/service.ts:994-1008`), dan cutoff SQL (`24 jam` di `apps/api/src/wallet/service.ts:195, 309, 408, 487`).
  - *Solusi & Mitigasi*: Mengganti pengecekan `isMidtrans` menjadi deteksi multi-gateway (`doku`, `midtrans`, `xendit`, `dana`, `online`) di `AdminInbox` dan Export CSV (`apps/web/views/app/order/components/order-client.tsx:285`), memperbarui `statusLabel()` agar kontekstual terhadap metode pembayaran online vs manual, menambahkan pemanggilan `publishInvoiceEvent()` di `initiatePayment()`, `checkPaymentStatus()` (`apps/api/src/wallet/payment.ts:528-542`), dan `autoExpireInvoices()`, menyelaraskan TTL kedaluwarsa dengan `payment_settings`, serta menambahkan one-shot expiry timer tanpa polling di sisi klien.

- [[../../rca/RCA-2026-10-24-DANA-WEBHOOK-AND-UAT-CHANGES.md|RCA: Analisis Bug Webhook DANA & Perubahan Terkait scratch_dana_uat]]
  - *File Dokumen*: `docs/rca/RCA-2026-10-24-DANA-WEBHOOK-AND-UAT-CHANGES.md`
  - *Tanggal Kejadian*: 24 Oktober 2026.
  - *Akar Masalah*: Pelanggaran kepatuhan standar SNAP API pada endpoint webhook DANA `POST /webhooks/dana` (`apps/api/src/routes/payment.ts:437-538`) yang mengembalikan HTTP 200 untuk error internal 5005601 dan menyamarkan `AuthError` menjadi sukses palsu (`2005600`); ketidaksinkronan path kanonikal (`/api/webhooks/dana` vs `/webhooks/dana`) pada verifikasi RSA-SHA256 (`packages/providers-dana/src/dana-payment.ts:34-173`); serta keberadaan artefak pengujian lokal eksternal `scratch_dana_uat` yang diabaikan pada `.gitignore` (`c5d6cbe07bb`) demi mengisolasi kredensial Sandbox dan runner pihak ketiga.
  - *Solusi & Mitigasi*: Standardisasi kode status HTTP sesuai spesifikasi SNAP (200, 401, 404, 500), penghapusan penyamaran error otentikasi/validasi menjadi respons sukses, dinamisasi penentuan path kanonikal webhook dari request aktual, preservasi raw body untuk hashing SHA256, dan pembuatan regression test suite di `apps/api/src/wallet/wallet.test.ts`.

- [[../../rca/RCA-2026-10-09-PACKAGE-CATALOG-CACHE-SYNC.md|RCA: Paket Sparks Baru Tidak Langsung Muncul di Halaman /app/order]]
  - *File Dokumen*: `docs/rca/RCA-2026-10-09-PACKAGE-CATALOG-CACHE-SYNC.md`
  - *Tanggal Kejadian*: 09 Oktober 2026.
  - *Akar Masalah*: Penambahan paket baru di halaman Admin Packages tersimpan di database tetapi tidak terrefleksi di frontend pengguna karena TanStack Query cache `orderPackages()` tidak diinvalidasi secara tepat waktu.
  - *Solusi & Mitigasi*: Menerapkan pemanggilan invalidasi ganda `orderPackages` dan `catalogPackages` pada form admin (`apps/web/views/admin/packages/components/packages-list.tsx:154-155`) serta penyesuaian `staleTime: 5000` dan `refetchOnMount: "always"` di `apps/web/views/app/order/order-view.tsx:60-63`.

- [[../../rca/RCA-2026-10-09-UNAUTHENTICATED-CHECKOUT-LOGIN-LOOP.md|RCA: Unauthenticated Checkout Login Loop & Manual QRIS Modal]]
  - *File Dokumen*: `docs/rca/RCA-2026-10-09-UNAUTHENTICATED-CHECKOUT-LOGIN-LOOP.md`
  - *Tanggal Kejadian*: 09 Oktober 2026.
  - *Akar Masalah*: Pengunjung tanpa login yang menekan tombol bayar mengalami perulangan pembukaan modal login karena cache profil pengguna berstatus basi (*stale*) selama 5 menit dan ketiadaan resume otomatis pasca-otentikasi.
  - *Solusi & Mitigasi*: Integrasi `invalidateAuthQueries()` pada `apps/web/hooks/use-login.ts:59-67`, implementasi `pendingPayRef` untuk eksekusi checkout otomatis pasca-login di `apps/web/views/checkout/checkout-view.tsx:210-230`, dan perbaikan modal instruksi QRIS transfer manual di tempat.

- [[../../rca/RCA-2026-10-09-DANA-REFUND-AND-CANCEL-INQUIRY.md|RCA & Technical Inquiry: Kendala Pengujian Sandbox DANA Refund & Cancel]]
  - *File Dokumen*: `docs/rca/RCA-2026-10-09-DANA-REFUND-AND-CANCEL-INQUIRY.md`
  - *Tanggal Kejadian*: 09 Oktober 2026.
  - *Akar Masalah*: Pengujian API Refund dan Cancel pada transaksi Virtual Account DANA Sandbox menghasilkan error internal gateway `5005801` dan `4035815` (Transaction Not Permitted).
  - *Solusi & Mitigasi*: Dokumentasi spesifikasi penanganan error gateway pada `apps/api/src/routes/payment.ts:338-360` untuk membedakan kesalahan permanen (HTTP 200 dengan format error resmi DANA agar tidak retry) vs error infrastruktur internal (HTTP 500/5005601).

---

## Playbook Telusur

Panduan 4 langkah investigasi sistematis saat terjadi anomali pemesanan, invoice macet, atau keluhan pembayaran:

### Langkah 1: Analisis Respon Jaringan & Payload Klien di DevTools
- Buka tab Network pada Browser Developer Tools di halaman `/checkout` atau `/app/order`.
- Periksa panggilan ke `GET /api/catalog/topup`: pastikan paket yang dimaksud ada dalam array respons JSON dengan flag `active: true`.
- Periksa panggilan ke `POST /api/invoices`: pastikan mengembalikan status `200 OK` dengan payload `{ id, uniqueCode, amountIdr, points }` dan bukan `400 Validation Error`.
- Periksa panggilan ke `POST /api/invoices/:id/pay`: pastikan mengembalikan `paymentUrl` atau `tokenId` yang valid dari payment gateway aktif.

### Langkah 2: Periksa Log Backend Fastify untuk Transaksi & Webhook
- Jalankan pengecekan log API Fastify:
  - Cari log event inisiasi pembayaran: `invoice.gateway_payment_initiated` pada `apps/api/src/wallet/payment.ts:155-167`.
  - Cari log penerimaan webhook: `midtrans.webhook_received`, `xendit.webhook_received`, `dana.webhook_received`, atau `doku.webhook_received` (`apps/api/src/routes/payment.ts:256-267`).
  - Verifikasi apakah webhook ditolak oleh signature mismatch (`PAYMENT_NOTIFICATION_INVALID` / `C007`).
  - Verifikasi apakah notifikasi mengembalikan `midtrans.webhook_processed` atau `already_paid`.

### Langkah 3: Periksa Status Basis Data PostgreSQL
- Periksa record pada tabel `prisma.invoice` (`prisma/schema.prisma:253-295`):
  - Kueri `SELECT * FROM "Invoice" WHERE "uniqueCode" = 'INV-...'`.
  - Pastikan status invoice (`status`): apakah tertahan di `unpaid`, berpindah ke `awaiting_review`, `paid`, `rejected`, atau `expired`.
  - Jika metode gateway online: periksa field `gatewayToken`, `gatewayPaymentUrl`, dan `gatewayExpiredAt`.
  - Jika metode transfer manual: periksa field `proofStorageKey` dan `proofSubmittedAt`.
- Periksa tabel `prisma.ledgerEntry` (`prisma/schema.prisma:234-251`):
  - Kueri `SELECT * FROM "LedgerEntry" WHERE "invoiceId" = '...'`.
  - Pastikan record kredit topup bertipe `topup` dengan status `posted` telah terbentuk dengan jumlah poin yang tepat.

### Langkah 4: Uji Konfigurasi Gateway & Cache Aplikasi
- Periksa konfigurasi metode pembayaran di tabel `AppSetting` dengan kunci `PAYMENT_SETTINGS_KEY` (`apps/api/src/admin/service.ts:35-66`):
  - Pastikan `activeOnlineGateway` bernilai `midtrans`, `xendit`, `dana`, atau `doku` sesuai ketersediaan environment credentials.
  - Pastikan `manualPaymentEnabled` bernilai `true` jika fitur transfer manual QRIS dibuka.
- Jika data paket di frontend tidak sinkron: lakukan refresh paksa peramban atau verifikasi apakah invalidasi `orderPackages()` terpanggil dengan benar.
