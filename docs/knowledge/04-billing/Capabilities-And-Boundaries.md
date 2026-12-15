---
feature: billing
guardian: guardian-billing
doc_type: boundaries
source_commit: 5c6e501
updated: 2026-11-01
tags: [guardian/billing, doc/boundaries]
---

# Kapabilitas & Batasan: Dompet Koin & Ledger (Billing)

Dokumen ini mendefinisikan batas kewenangan operasional (*capabilities & boundaries*), invariant arsitektur wajib, keputusan ADR, serta daftar penanganan kode error terstandarisasi untuk domain Dompet Koin & Ledger (`guardian-billing`).

---

## Bisa Dilakukan

Hal-hal yang secara sah menjadi wewenang dan kapabilitas domain Dompet Koin & Ledger:

1. **Pengelolaan Saldo Koin & Agregasi SQL SUM**:
   - Menghitung saldo riil koin pengguna (*available* dan *held*) secara on-demand via `computeBalance` (`packages/wallet/src/ledger.ts:32-63`) yang mengeksekusi Prisma `groupBy` SQL SUM pada entri buku besar.
   - Menyajikan endpoint pembacaan saldo dompet `GET /customer/coin` (alias `/api/wallet`) dengan header pencegahan cache peramban (`apps/api/src/routes/wallet.ts:122-128`).
   - Menyediakan hook frontend reaktif `useWallet` dengan konfigurasi `staleTime: 0` dan invalidasi otomatis on-demand (`apps/web/hooks/use-wallet.ts:1-44`).
2. **Manajemen Siklus Mutasi Buku Besar (Ledger Lifecycle ADR 0008)**:
   - Menahan koin saat pengguna mengajukan tugas AI via `holdForJob` (`packages/wallet/src/ledger.ts:177-189`) dengan tipe `hold`, status `pending`, dan kunci `hold:<jobId>`.
   - Mengeksekusi pemotongan koin permanen via `captureJob` (`packages/wallet/src/ledger.ts:191-223`) saat worker mengonfirmasi tugas AI berhasil: membatalkan hold menjadi `void` dan mencatat entri `capture` berstatus `posted`.
   - Mengeksekusi pengembalian koin utuh via `releaseJob` (`packages/wallet/src/ledger.ts:225-257`) saat worker melaporkan tugas AI gagal: membatalkan hold menjadi `void` dan mencatat entri `release` berstatus `posted`.
   - Menegakkan pemeriksaan kecukupan saldo `assertEnoughPoints(available, cost)` (`packages/wallet/src/ledger.ts:259-263`) sebelum mengizinkan antrean pekerjaan AI.
   - Menyajikan daftar riwayat mutasi buku besar koin `GET /customer/coin/ledger` (`apps/api/src/routes/wallet.ts:130-139`, `apps/api/src/wallet/service.ts:718-745`).
3. **Proteksi Konkurensi & Pessimistic Row Locking**:
   - Mengunci baris tabel `Wallet` via raw query `SELECT "userId" FROM "Wallet" WHERE "userId" = $userId FOR UPDATE` di setiap mutasi saldo finansial (`packages/wallet/src/ledger.ts:127`, `packages/wallet/src/ledger.ts:208`, `packages/wallet/src/ledger.ts:241`, `apps/api/src/wallet/service.ts:526`).
   - Mencegah *race condition* penarikan saldo ganda, pemotongan simultan, atau drift saldo antar-transaksi paralel secara mutlak.
4. **Pengelolaan Daftar Tagihan & Paginasi Server-Side (ADR 0018)**:
   - Menyediakan daftar tagihan pelanggan `GET /invoices` (`apps/api/src/routes/wallet.ts:219-227`, `apps/api/src/wallet/service.ts:146-168`) dan detail tagihan `GET /invoices/:id` (`apps/api/src/routes/wallet.ts:229-238`, `apps/api/src/wallet/service.ts:140-144`).
   - Menyediakan antrean tagihan administratif `GET /admin/invoices` (`apps/api/src/routes/wallet.ts:364-395`, `apps/api/src/wallet/service.ts:237-347`).
   - Menegakkan parameter kueri server-side (`page`, `limit`, `status`, `sortBy`, `sortOrder`, `q`) pada query layer database PostgreSQL (`docs/adr/0018-server-side-pagination-sorting-filtering.md:1-50`).
5. **Pembatalan Tagihan (User & Admin Cancel)**:
   - Melayani pembatalan tagihan mandiri oleh pelanggan `POST /invoices/:id/cancel` & `POST /customer/invoices/:id/cancel` (`apps/api/src/routes/wallet.ts:275-297`, `apps/api/src/wallet/service.ts:628-678`).
   - Melayani pembatalan tagihan oleh operator admin `POST /admin/invoices/:id/cancel` (`apps/api/src/routes/wallet.ts:446-456`, `apps/api/src/wallet/service.ts:680-716`).
   - Menolak pembatalan pada tagihan yang telah lunas (`paid`) atau kedaluwarsa (`expired`).
6. **Otomatisasi Kedaluwarsa Tagihan (Auto-Expire Decoupling)**:
   - Menjalankan penandaan kedaluwarsa massal pada tagihan `unpaid` yang melewati `gatewayExpiredAt` (default 10 menit via `onlineExpiryMinutes`) atau batas kedaluwarsa transfer manual via `manualExpiryMinutes` (default 60 menit) via `autoExpireInvoices` (`apps/api/src/wallet/service.ts:248-296`), serta menyiarkan perubahan via `publishInvoiceEvent` SSE.
   - Menjalankan trigger lazy non-blocking `triggerLazyAutoExpire` (`apps/api/src/wallet/service.ts:301-308`) dengan batas pendinginan 30 detik via `setImmediate`.
   - Menjalankan scheduler berkala `startInvoiceExpirationScheduler` (`apps/api/src/wallet/service.ts:320-347`) setiap 60 detik secara unref interval.
7. **Kurasi Bukti Pembayaran Manual oleh Administrator**:
   - Menyajikan metrik antrean kurasi `GET /admin/notifications` (`apps/api/src/routes/wallet.ts:358-362`, `apps/api/src/wallet/service.ts:349-403`).
   - Menyajikan metadata bukti bayar `GET /admin/invoices/:id/proof` (`apps/api/src/routes/wallet.ts:397-406`, `apps/api/src/wallet/service.ts:487-498`) dan stream berkas privat inline `GET /admin/invoices/:id/file` (`apps/api/src/routes/wallet.ts:408-421`, `apps/api/src/wallet/service.ts:500-510`).
   - Menyetujui tagihan transfer manual `POST /admin/invoices/:id/approve` (`apps/api/src/routes/wallet.ts:423-432`, `apps/api/src/wallet/service.ts:512-594`) yang mencatat mutasi ledger `topup`, memperbarui status menjadi `paid`, menulis audit log, dan menyiarkan event SSE.
   - Menolak tagihan menunggu kurasi `POST /admin/invoices/:id/reject` (`apps/api/src/routes/wallet.ts:434-444`, `apps/api/src/wallet/service.ts:596-626`) disertai catatan alasan penolakan wajib.
   - Memeriksa status transaksi pembayaran terkini langsung ke payment gateway `GET /admin/invoices/:id/payment-status` (`apps/api/src/routes/payment.ts:203-220`, `apps/api/src/wallet/payment.ts:419-514`).
8. **Penyesuaian Saldo Dompet Manual oleh Admin**:
   - Menyesuaikan saldo koin pengguna `POST /admin/topup/poin/:userId` (`apps/api/src/routes/admin.ts:408-425`, `apps/api/src/admin/service.ts:666-704`, `packages/wallet/src/ledger.ts:97-166`).
   - Memvalidasi batas input integer non-nol (|amount| ≤ 1.000.000), alasan wajib 3–500 karakter, kunci idempotensi `adjust:<userId>:<clientKey>`, dan pencatatan jejak audit `wallet.adjusted`.
9. **Penyelenggaraan Kanal Realtime SSE Bebas Polling**:
   - Mengoperasikan streaming SSE pelanggan `/invoices/events` (`apps/api/src/routes/wallet.ts:145-202`) dan admin `/admin/invoices/events` (`apps/api/src/routes/wallet.ts:299-356`).
   - Menyalurkan event melalui Redis Multiplexer (`apps/api/src/lib/redis-multiplexer.ts:1-101`) dan mengirimkan denyut jantung `:ping` tiap 15 detik untuk membersihkan koneksi zombie.
10. **Perlindungan Finansial Nol-Sentuhan (Zero-Touch Financial Shield) & Zero Auto-Deduction**:
    - Memastikan bahwa integrasi etalase galeri ke Studio AI (`satulabs:pending_remix`) hanya mengisi formulir antarmuka dan tidak pernah memotong atau menahan saldo koin Sparks secara otomatis (`apps/web/hooks/use-generate-studio.ts:721-742`).
    - Pengujian yang mengeksekusi pemotongan saldo atau siklus debit ledger diisolasi mutlak pada Fase 5 dan dikunci (`LOCKED_AWAITING_USER_APPROVAL`) hingga persetujuan manual eksplisit diberikan oleh User.

---

## Tidak Boleh Dilakukan

Batasan tegas (*strict boundaries*) yang dilarang keras dilakukan oleh domain Billing:

1. **Dilarang Membuat Tagihan Baru dari Sesi Checkout (`POST /invoices`)**:
   - Pembuatan tagihan baru dari pemilihan paket koin dimiliki secara eksklusif oleh `guardian-order` (`apps/api/src/routes/wallet.ts:204-217`). Domain billing hanya mengelola tagihan yang telah tersimpan.
2. **Dilarang Menerima atau Mengunggah Bukti Pembayaran Awal (`POST /invoices/:id/proof`)**:
   - Penerimaan unggahan multipart berkas struk pembayaran dari pelanggan dimiliki oleh `guardian-order` (`apps/api/src/routes/wallet.ts:240-273`). Domain billing menerima tagihan yang sudah dipindahkan ke status `awaiting_review` untuk dikurasi.
3. **Dilarang Menentukan atau Memodifikasi Harga Paket Koin Publik**:
   - Penentuan tarif harga Rupiah dan bonus koin katalog paket dikelola oleh domain `order` (`apps/api/src/wallet/catalog.ts:43-87`).
4. **Dilarang Memvalidasi Tanda Tangan Webhook Payment Gateway**:
   - Verifikasi tanda tangan kriptografis webhook eksternal (Midtrans SHA-512, Xendit callback token, DANA RSA-SHA256, DOKU HMAC-SHA256) ditangani oleh domain `order` (`apps/api/src/routes/payment.ts:243-497`).
5. **Dilarang Memotong Saldo Tanpa Siklus Ledger Hold / Capture**:
   - Dilarang menyediakan endpoint arbitrer yang langsung memotong saldo pengguna tanpa melewati siklus penahanan `holdForJob` dan konfirmasi penyelesaian `captureJob` sesuai ADR 0008 (`docs/adr/0008-credits-hold.md:1-16`).
6. **Dilarang Mengizinkan Client-Side Polling untuk Refresh Saldo atau Status Invoice**:
   - Klien dilarang melakukan polling interval berkala untuk memeriksa status transaksi atau saldo koin. Sinkronisasi wajib berbasis Server-Sent Events (SSE) dan on-demand invalidation TanStack Query (`apps/web/AGENTS.md:50`, `apps/web/components/app-workspace.tsx:65-98`).
7. **Dilarang Membatalkan atau Menolak Tagihan yang Telah Berstatus `paid`**:
   - Tagihan yang telah lunas bersifat final dan tidak boleh diubah statusnya menjadi `canceled` atau `rejected` (`apps/api/src/wallet/service.ts:515`, `apps/api/src/wallet/service.ts:634`, `apps/api/src/wallet/service.ts:686`).
8. **Dilarang Melakukan Client-Side Pagination atau Slicing pada Tabel Data**:
   - Frontend dilarang mengambil seluruh data transaksi/tagihan lalu memotong array via `.slice()`. Seluruh paginasi, pengurutan, dan penyaringan wajib diselesaikan di layer database PostgreSQL (ADR 0018: `docs/adr/0018-server-side-pagination-sorting-filtering.md:1-50`).
9. **Dilarang Memutasi Saldo atau Mengubah Status Transaksi Otomatis dari Saluran Pengaduan Pelanggan (Zero-Touch Financial Shield)**:
   - Pengaduan pelanggan via `/app/support` (`POST /customer/support`) murni merupakan kanal komunikasi satu arah melalui email. Sistem dilarang secara otomatis mengembalikan dana (*auto-refund*), melepas hold saldo (*auto-release*), atau mengubah status invoice tanpa melalui proses kurasi dan persetujuan manual administrator di `/admin/invoices` atau `/admin/topup/poin/:userId` (`docs/architecture/TASK-20261030-CUSTOMER-SUPPORT.arch.md:32-35`, `apps/api/src/auth/service.ts:1932-1996`, `apps/api/src/routes/auth.ts:680-692`).

---

## Invariant & ADR

Prinsip rancangan tidak dapat dinegosiasikan yang wajib dipertahankan:

1. **ADR 0008 — Poin via Ledger Hold / Capture (`docs/adr/0008-credits-hold.md:1-16`)**:
   - Poin dipotong saat submit melalui reservasi `hold` (`pending`), dieksekusi potong permanen saat worker sukses via `capture` (`posted`), dan dikembalikan utuh saat worker gagal via `release` (`posted`). Klien tidak memiliki wewenang memotong koin secara langsung.
2. **ADR 0018 — Server-Side Query, Pagination, Sorting, dan Filtering (`docs/adr/0018-server-side-pagination-sorting-filtering.md:1-50`)**:
   - Endpoint daftar data (`GET /admin/invoices`, `GET /invoices`, `GET /customer/coin/ledger`) wajib mengeksekusi parameter `page`, `limit`, `status`, `sortBy`, `sortOrder`, dan `q` langsung pada kueri database (Prisma / SQL `WHERE`, `ORDER BY`, `LIMIT`, `OFFSET`).
3. **Agregasi SQL SUM sebagai Sumber Kebenaran Tunggal**:
   - Nilai koin yang tersedia (*available*) dan tertahan (*held*) dihitung secara mutlak dari akumulasi entri tabel `LedgerEntry` (`packages/wallet/src/ledger.ts:32-63`). Nilai `availableCached` pada model `Wallet` hanyalah cache proyeksi sekunder.
4. **Pessimistic Row Locking Serial**:
   - Seluruh mutasi saldo dan perubahan status persetujuan invoice wajib mengeksekusi raw SQL `SELECT "userId" FROM "Wallet" WHERE "userId" = ... FOR UPDATE` dalam transaksi ACID (`packages/wallet/src/ledger.ts:127`, `apps/api/src/wallet/service.ts:526`).
5. **Decoupled Auto-Expire**:
   - Pembaruan status tagihan kedaluwarsa tidak boleh memblokir kueri pembacaan pelanggan, melainkan didelegasikan ke scheduler interval unref dan lazy trigger non-blocking (`apps/api/src/wallet/service.ts:189-234`).
6. **Zero Client Polling**:
   - Komunikasi pembaruan transaksi wajib memanfaatkan Server-Sent Events melalui Redis multiplexer (`apps/web/AGENTS.md:50`, `apps/api/src/routes/wallet.ts:145-202`).

---

## Kode Error

Daftar kode kesalahan terstandarisasi yang diterbitkan oleh domain Dompet Koin & Ledger:

| Kode Error | Simbol Konstant | HTTP Status | Pesan & Pemicu | Mitigasi / Penanganan |
|---|---|---|---|---|
| `C001` | `ErrorCodes.INVOICE_NOT_PAYABLE` | 400 | "Invoice yang sudah dibayar tidak dapat dibatalkan" / "Invoice sudah kedaluwarsa dan tidak dapat dibatalkan" / "Hanya invoice menunggu kurasi yang bisa disetujui/ditolak" | Pastikan operasi perubahan status hanya diajukan pada tagihan dengan status yang memenuhi prasyarat state machine. |
| `C002` | `ErrorCodes.PROOF_REQUIRED` | 400 | "Invoice belum punya bukti yang menunggu kurasi" | Permohonan persetujuan kurasi admin ditolak jika berkas bukti transfer belum diunggah atau tidak ditemukan. |
| `B003` | `ErrorCodes.INSUFFICIENT_POINTS` | 402 | "Poin tidak cukup" | Pengguna mengajukan job AI dengan biaya melebihi saldo koin *available* atau penyesuaian saldo admin menghasilkan saldo minus. Arahkan pengguna ke halaman `/app/order`. |
| `E002` | `ErrorCodes.VALIDATION_ERROR` | 400 | "Alasan penolakan wajib diisi" / "Amount harus bilangan bulat selain 0" / "Alasan wajib diisi (3–500 karakter)" | Perbaiki payload request dari formulir frontend sesuai batasan panjang teks dan jenis tipe data. |
| `E003` | `ErrorCodes.NOT_FOUND` | 404 | "Invoice tidak ditemukan" / "User tidak ditemukan" | Periksa keabsahan ID invoice atau pengguna target pada basis data. |
