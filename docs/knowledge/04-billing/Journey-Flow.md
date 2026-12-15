---
feature: billing
guardian: guardian-billing
doc_type: journey
source_commit: 5c6e501
updated: 2026-11-01
tags: [guardian/billing, doc/journey]
---

> [!WARNING] Diekstrak dari commit cb5f3d9. Perubahan payment/wallet yang belum di-commit di main saat 2026-10-23 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Alur Perjalanan Pengguna (Journey Flow): Dompet Koin & Ledger (Billing)

Dokumen ini mendefinisikan lima alur perjalanan (*journey flow*) inti domain Dompet Koin & Ledger (`guardian-billing`), mencakup penyelesaian pembayaran tagihan dan pembaruan saldo event-driven via SSE bebas polling, kurasi bukti transfer manual oleh administrator, kedaluwarsa tagihan otomatis berarsitektur *decoupled*, pembatalan tagihan oleh pengguna, serta orkestrasi siklus penahanan dan pemotongan saldo koin (*hold → capture | release*) pada eksekusi tugas AI.

---

## Journey 1: Invoice Dibayar → Kredit Poin → SSE Update Saldo (Realtime Bebas Polling)

Alur ketika sebuah invoice dinyatakan lunas (baik melalui webhook otomatis payment gateway maupun pengecekan status), mutasi kredit `topup` dicatat ke dalam buku besar dengan proteksi kunci baris pesimistik (*pessimistic row locking*), event disiarkan melalui bus Redis Pub/Sub, dan antarmuka pengguna memperbarui saldo koin secara seketika (*event-driven*) tanpa melakukan polling berulang.

### Diagram Alur Interaksi (Journey 1)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna Terautentikasi
  participant Web as Next.js Web (apps/web/components/app-workspace.tsx)
  participant SSE as SSE Endpoint (/invoices/events)
  participant Redis as Redis Multiplexer (Channel invoice-events)
  participant Pay as Payment Handler (apps/api/src/wallet/payment.ts)
  participant DB as PostgreSQL (Prisma)
  participant Ledger as Ledger Engine (packages/wallet/src/ledger.ts)

  Web->>SSE: Buka koneksi EventSource("/api/invoices/events")
  SSE->>Redis: Subscribe channel "invoice-events:<userId>"
  SSE-->>Web: Event "connected" (Koneksi streaming aktif)
  Note over Web,SSE: Denyut jantung :ping dikirim berkala tiap 15 detik

  Pay->>DB: Settle pembayaran invoice (idempotencyKey "gateway:<invoiceId>")
  activate Pay
  Pay->>DB: BEGIN TRANSACTION (SERIALIZABLE/PESSIMISTIC)
  Pay->>DB: SELECT "userId" FROM "Wallet" WHERE "userId" = $userId FOR UPDATE
  Pay->>DB: prisma.invoice.update({ status: "paid", paidAt: now() })
  Pay->>DB: prisma.ledgerEntry.create({ type: "topup", status: "posted", amount: points })
  Pay->>DB: prisma.wallet.update({ version: { increment: 1 } })
  Pay->>DB: COMMIT TRANSACTION
  deactivate Pay

  Pay->>Ledger: refreshWalletCache(userId)
  Ledger->>DB: computeBalance(userId) via SQL SUM
  Ledger->>DB: UPDATE "Wallet" SET "availableCached" = $bal

  Pay->>Redis: publishInvoiceEvent({ type: "invoice_updated", invoiceId, status: "paid" })
  Redis->>SSE: Broadcast payload pesan ke pelanggan
  SSE-->>Web: Event data: {"type": "invoice_updated", "invoiceId": "..."}

  Note over Web: TanStack Query on-demand invalidation (BEBAS POLLING)
  Web->>Web: invalidateQueries([queryKeys.wallet(), queryKeys.billingLedger()])
  Web->>DB: Refetch GET /api/wallet (Ambil saldo terkini hasil agregasi)
  DB-->>Web: 200 OK { available: 500, held: 0, currency: "points" }
  Web->>User: Perbarui angka koin di Navbar & Billing View seketika
```

### Rantai Langkah Telusur (Journey 1)

| Langkah | Komponen Aktor | File & Baris Bukti | Deskripsi Operasi & State Change |
|---|---|---|---|
| 1 | Client SSE Setup | `apps/web/components/app-workspace.tsx:71-77` | Klien Next.js membuka satu koneksi langganan `EventSource("/api/invoices/events")` saat aplikasi dimuat. |
| 2 | Fastify SSE Route | `apps/api/src/routes/wallet.ts:145-185` | Endpoint SSE memvalidasi sesi pengguna, mengatur header streaming tanpa buffer, dan mendaftarkan subscriber ke multiplexer. |
| 3 | Payment Settle Transaction | `apps/api/src/wallet/payment.ts:288-341` | Transaksi pelunasan mengunci baris `Wallet` via `SELECT ... FOR UPDATE` dan memperbarui status invoice menjadi `paid`. |
| 4 | Ledger Topup Mutation | `apps/api/src/wallet/payment.ts:342-353` | Entri baru `LedgerEntry` tipe `topup` berstatus `posted` dicatat dengan kunci idempotensi unik `gateway:<invoiceId>`. |
| 5 | Cache Projection Update | `packages/wallet/src/ledger.ts:168-175` | Proyeksi kolom `availableCached` diperbarui via `refreshWalletCache(userId)` berdasarkan hasil `computeBalance`. |
| 6 | Redis Event Publishing | `apps/api/src/wallet/service.ts:32-51` | Fungsi `publishInvoiceEvent` menerbitkan event `invoice_updated` ke channel Redis `invoice-events:<userId>` dan `invoice-events:all`. |
| 7 | SSE Event Delivery | `apps/api/src/routes/wallet.ts:180-185` | Multiplexer menerima notifikasi pub/sub dan mengalirkannya ke soket HTTP klien aktif. |
| 8 | Event-Driven Invalidation | `apps/web/components/app-workspace.tsx:78-83` | Handler klien menerima pesan `invoice_updated` dan mengeksekusi invalidasi query cache `wallet` dan `billingLedger`. |
| 9 | Saldo Fresh Fetch | `apps/api/src/routes/wallet.ts:122-128` | Frontend memanggil `GET /customer/coin`, backend menghitung saldo via agregasi SQL SUM, mengembalikan nominal terbaru. |
| 10 | UI Balance Update | `apps/web/views/app/billing/billing-view.tsx:50-70` | Nilai koin yang tersedia (*available*) dan tertahan (*held*) diperbarui secara instan pada antarmuka pengguna. |

---

## Journey 2: Admin Approve Bukti Transfer Manual → Mutasi Posted → SSE

Alur ketika pengguna membayar tagihan transfer manual dan mengunggah struk, invoice berstatus `awaiting_review` masuk ke antrean kurasi dashboard `/admin`, operator admin memverifikasi keabsahan bukti bayar, menyetujui transaksi (`POST /admin/invoices/:id/approve`), sistem menerbitkan mutasi kredit koin, mencatat audit log, dan menyiarkan notifikasi penyelesaian ke klien dan admin.

### Diagram Alur Interaksi (Journey 2)

```mermaid
sequenceDiagram
  autonumber
  actor Admin as Operator Administrator
  participant AdminUI as Admin Inbox (/admin)
  participant API as Fastify Backend (apps/api)
  participant Storage as Object Storage Port
  participant Service as Billing Service (apps/api/src/wallet/service.ts)
  participant DB as PostgreSQL (Prisma)
  participant Redis as Redis Multiplexer

  Admin->>AdminUI: Buka tab "Menunggu Kurasi" di /admin
  AdminUI->>API: GET /api/admin/invoices?status=kurasi&page=1&limit=10
  API->>DB: listAdminInvoices (Filter status: "awaiting_review")
  DB-->>API: { items: [...], pagination: { total: 1 } }
  API-->>AdminUI: 200 OK daftar invoice menunggu verifikasi

  Admin->>AdminUI: Klik "Preview Bukti" pada item invoice
  AdminUI->>API: GET /api/admin/invoices/:id/file
  API->>Storage: proofBytesForAdmin(deps.storage, invoiceId)
  Storage-->>API: { bytes, contentType: "image/webp" }
  API-->>AdminUI: Stream binary gambar struk (inline preview)

  Admin->>AdminUI: Verifikasi nominal transfer cocok, klik tombol "Setujui"
  AdminUI->>API: POST /api/admin/invoices/:id/approve
  API->>Service: approveInvoice(invoiceId, adminUserId)

  activate Service
  Service->>DB: BEGIN TRANSACTION (Pessimistic Row Lock)
  Service->>DB: SELECT "userId" FROM "Wallet" WHERE "userId" = $userId FOR UPDATE
  Service->>DB: UPDATE "Invoice" SET status="paid", paidAt=now(), paidByAdminId=$admin
  Service->>DB: UPDATE "Wallet" SET version = version + 1
  Service->>DB: INSERT INTO "LedgerEntry" (type="topup", status="posted", points, idempotencyKey="topup:<id>")
  Service->>DB: INSERT INTO "AuditLog" (action="invoice.approved", actorId=$admin, target=$id)
  Service->>DB: COMMIT TRANSACTION
  deactivate Service

  Service->>DB: refreshWalletCache(userId)
  Service->>DB: recordUserActivity({ action: "billing.invoice_paid" })
  Service->>Redis: publishInvoiceEvent(paid) (Salurkan ke channel user & admin)

  API-->>AdminUI: 200 OK Invoice telah disetujui
  AdminUI->>AdminUI: Hapus item dari tab kurasi & tampilkan toast sukses
  Redis-->>AdminUI: Event via SSE /api/admin/invoices/events menyegarkan counter antrean
```

### Rantai Langkah Telusur (Journey 2)

| Langkah | Komponen Aktor | File & Baris Bukti | Deskripsi Operasi & State Change |
|---|---|---|---|
| 1 | Admin Inbox View | `apps/web/views/admin/components/admin-inbox.tsx:60-90` | Operator admin membuka antarmuka `/admin` dengan tab aktif `kurasi` (`activeTab === "kurasi"`). |
| 2 | Admin Invoices Fetch | `apps/api/src/routes/wallet.ts:364-395` | Endpoint memproses kueri `status=kurasi`, meneruskan ke `listAdminInvoices` dengan paginasi server-side ADR 0018. |
| 3 | Filter Awaiting Review | `apps/api/src/wallet/service.ts:285-288` | Kueri Prisma menyaring entri berstatus murni `awaiting_review` dari tabel `Invoice`. |
| 4 | Stream Berkas Bukti | `apps/api/src/routes/wallet.ts:408-421` | Admin mengklik inspeksi bukti; backend membaca stream objek via `proofBytesForAdmin` (`apps/api/src/wallet/service.ts:500-510`). |
| 5 | Approve Submission | `apps/web/views/admin/components/admin-inbox.tsx:195-215` | Admin mengonfirmasi kecocokan dana, mengirimkan request `POST /api/admin/invoices/:id/approve`. |
| 6 | Pessimistic Lock Check | `apps/api/src/wallet/service.ts:521-526` | Backend membuka transaksi dan mengeksekusi `SELECT "userId" FROM "Wallet" ... FOR UPDATE`. |
| 7 | Atomic Status Move | `apps/api/src/wallet/service.ts:527-542` | Status invoice diubah dari `awaiting_review` ke `paid`, mencatat `paidByAdminId` dan `reviewedByAdminId`. |
| 8 | Credit Ledger Entry | `apps/api/src/wallet/service.ts:544-554` | Pembuatan entri ledger `topup` dengan status `posted` dan idempotencyKey `topup:<invoiceId>`. |
| 9 | Audit Log Persistence | `apps/api/src/wallet/service.ts:555-563` | Audit log `invoice.approved` disimpan memuat identitas admin penilai dan nominal poin yang dikreditkan. |
| 10 | Realtime Notification | `apps/api/src/wallet/service.ts:581-582` | `publishInvoiceEvent` memicu pembaruan serentak pada klien pembeli dan dasbor kurasi admin via SSE. |

---

## Journey 3: Invoice Expire Otomatis (Decoupled GET & Write Transaction)

Alur ketika tagihan berstatus `unpaid` melewati batas waktu toleransi pembayaran online (`gatewayExpiredAt`, default 10 menit via `onlineExpiryMinutes`) atau transfer manual (`manualExpiryMinutes`, default 60 menit sejak dibuat). Sistem mengeksekusi pembaruan status kedaluwarsa secara terisolasi tanpa membebani latensi kueri pembacaan pelanggan, baik melalui penjadwal latar belakang (*background scheduler*) maupun pemicu berkala (*lazy cooldown trigger*), serta menyiarkan `publishInvoiceEvent` ke kanal SSE.

### Diagram Alur Interaksi (Journey 3)

```mermaid
sequenceDiagram
  autonumber
  participant Scheduler as Invoice Scheduler (startInvoiceExpirationScheduler)
  participant Lazy as Lazy Trigger (triggerLazyAutoExpire)
  participant Service as Wallet Service (apps/api/src/wallet/service.ts)
  participant DB as PostgreSQL (Prisma)
  participant User as Pengguna / Pembaca Invoice

  alt Jalur 1: Scheduler Interval Latar Belakang (Tiap 60 Detik)
    Scheduler->>Service: Eksekusi autoExpireInvoices() via unref timer
    Service->>DB: prisma.invoice.updateMany(where: unpaid & expired, data: { status: "expired" })
    DB-->>Service: { count: N }
    Note over Service: Catat log info: wallet.invoices_auto_expired (count: N)
  else Jalur 2: Lazy Trigger Non-Blocking saat Transaksi Masuk
    User->>Service: Buat invoice baru (createInvoice)
    Service->>Lazy: triggerLazyAutoExpire()
    Note over Lazy: Pengecekan cooldown 30 detik (LAZY_EXPIRE_COOLDOWN_MS)
    Lazy->>Service: setImmediate(() => autoExpireInvoices())
    Service->>DB: Eksekusi asinkron non-blocking tanpa menyandera kueri klien
  else Jalur 3: Evaluasi Virtual pada Kueri Daftar Admin
    User->>Service: GET /api/admin/invoices?status=expired
    Service->>DB: Kueri WHERE status = "expired" OR (status = "unpaid" AND expiredCondition)
    Note over Service: Status kedaluwarsa tersaring akurat tanpa write lock sinkron
    DB-->>Service: Daftar tagihan kedaluwarsa
  end
```

### Rantai Langkah Telusur (Journey 3)

| Langkah | Komponen Aktor | File & Baris Bukti | Deskripsi Operasi & State Change |
|---|---|---|---|
| 1 | Scheduler Initialization | `apps/api/src/wallet/service.ts:207-234` | Fungsi `startInvoiceExpirationScheduler` dipanggil saat server aktif, memasang interval timer unref setiap 60 detik. |
| 2 | Initial Sweep Sweep | `apps/api/src/wallet/service.ts:212-221` | Scheduler melakukan sapuan awal non-blocking saat inisialisasi tanpa menghentikan proses boot Fastify. |
| 3 | Query Condition Matching | `apps/api/src/wallet/service.ts:248-265` | Menemukan invoice `unpaid` dengan kondisi `gatewayExpiredAt <= now` atau metode manual yang berumur `createdAt <= now - manualExpiryMinutes` (default 60 menit dari payment_settings). |
| 4 | Bulk Expire Mutation & SSE Broadcast | `apps/api/src/wallet/service.ts:285-300` | Eksekusi `prisma.invoice.updateMany` mengubah status target menjadi `expired` dalam satu operasi atomik database dan mem-publish `invoice_updated` via `publishInvoiceEvent`. |
| 5 | Lazy Cooldown Check | `apps/api/src/wallet/service.ts:186-195` | `triggerLazyAutoExpire` memeriksa apakah panggilan sebelumnya kurang dari 30.000 ms (`LAZY_EXPIRE_COOLDOWN_MS`) guna mencegah storm DB. |
| 6 | Non-Blocking Delegation | `apps/api/src/wallet/service.ts:192-194` | Delegasi penanganan kedaluwarsa ke giliran event loop berikutnya via `setImmediate`, menjamin endpoint pemanggil langsung merespons. |
| 7 | Decoupled Query Slicing | `apps/api/src/wallet/service.ts:258-276` | Kueri baca admin menyertakan kondisi virtual `expiredCondition` pada filter database, menghindari keharusan write tx saat kueri GET. |

---

## Journey 4: User Cancel Invoice (Pembatalan Mandiri oleh Pelanggan)

Alur ketika pengguna memutuskan untuk membatalkan tagihan koin yang belum dibayarkan melalui antarmuka riwayat tagihan, sistem memverifikasi kepemilikan tagihan, menegakkan batas invariant bahwa tagihan yang telah lunas atau kedaluwarsa tidak dapat dibatalkan, memperbarui status menjadi `canceled`, mencatat audit log, dan mengabarkan perubahan melalui kanal SSE.

### Diagram Alur Interaksi (Journey 4)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pelanggan Terautentikasi
  participant Web as Next.js Web (/app/billing atau /app/order)
  participant API as Fastify Backend (apps/api)
  participant Service as cancelInvoiceForUser (apps/api/src/wallet/service.ts)
  participant DB as PostgreSQL (Prisma)
  participant Redis as Redis Multiplexer

  User->>Web: Klik tombol "Batalkan Tagihan" pada invoice unpaid
  Web->>API: POST /api/invoices/:id/cancel { reason: "Ingin ganti paket" }
  API->>Service: cancelInvoiceForUser(session.userId, invoiceId, reason)

  activate Service
  Service->>DB: prisma.invoice.findFirst({ where: { id: invoiceId, userId } })
  DB-->>Service: Record Invoice

  alt Invoice Tidak Ditemukan
    Service-->>API: Lempar AuthError (NOT_FOUND, 404)
  else Status Invoice Adalah "paid"
    Service-->>API: Lempar AuthError (INVOICE_NOT_PAYABLE, 400) - "Invoice yang sudah dibayar tidak dapat dibatalkan"
  else Invoice Sudah Kedaluwarsa (Expired)
    Service->>DB: prisma.invoice.update({ status: "expired" })
    Service-->>API: Lempar AuthError (INVOICE_NOT_PAYABLE, 400) - "Invoice sudah kedaluwarsa"
  else Status Invoice Sudah "canceled" (Idempoten)
    Service-->>API: 200 OK kembalikan invoice saat ini
  else Status Valid untuk Dibatalkan ("unpaid" atau "awaiting_review")
    Service->>DB: prisma.invoice.update({ status: "canceled", reviewNote: "Dibatalkan oleh pelanggan: ..." })
    Service->>DB: prisma.auditLog.create({ action: "invoice.canceled", actorId: userId, target: invoiceId })
    Service->>Redis: publishInvoiceEvent(updated)
    Service-->>API: 200 OK Serialized Invoice (status: "canceled")
  end
  deactivate Service

  API-->>Web: 200 OK { id, status: "canceled", statusLabel: "Dibatalkan" }
  Redis-->>Web: Broadcast SSE invoice_updated
  Web->>User: Perbarui status baris tabel menjadi badge "Dibatalkan"
```

### Rantai Langkah Telusur (Journey 4)

| Langkah | Komponen Aktor | File & Baris Bukti | Deskripsi Operasi & State Change |
|---|---|---|---|
| 1 | Cancel Trigger | `apps/web/views/app/order/order-view.tsx:135-155` | Pengguna menekan tombol pembatalan pesanan pada rincian invoice terbuka. |
| 2 | Fastify Cancel Route | `apps/api/src/routes/wallet.ts:275-297` | Menerima rute `POST /invoices/:id/cancel` dan `/customer/invoices/:id/cancel`, memastikan otentikasi pelanggan. |
| 3 | Ownership Verification | `apps/api/src/wallet/service.ts:630-632` | Kueri mencari invoice dengan klausa ganda `{ id: invoiceId, userId }`; menolak jika bukan pemilik sah (HTTP 404). |
| 4 | Paid Invariant Guard | `apps/api/src/wallet/service.ts:634-636` | Memastikan invoice berstatus `paid` tidak dapat dibatalkan; melempar error `INVOICE_NOT_PAYABLE` (`C001`). |
| 5 | Expiry Guard | `apps/api/src/wallet/service.ts:638-654` | Mendeteksi jika tagihan telah kedaluwarsa secara waktu riil; memperbarui status ke `expired` dan menolak pembatalan. |
| 6 | Idempotency Return | `apps/api/src/wallet/service.ts:656-658` | Jika tagihan sudah berstatus `canceled`, fungsi mengembalikan data secara langsung tanpa menduplikasi operasi. |
| 7 | Cancel Mutation | `apps/api/src/wallet/service.ts:660-667` | Menyimpan status baru `canceled` dan menyematkan catatan pembatalan pelanggan ke kolom `reviewNote`. |
| 8 | Audit Log Creation | `apps/api/src/wallet/service.ts:669-678` | Menuliskan entri audit `invoice.canceled` ke tabel `AuditLog` dengan status sebelum pembatalan dan alasan. |
| 9 | Pub/Sub Delivery | `apps/api/src/wallet/service.ts:680-681` | Memanggil `publishInvoiceEvent` agar seluruh sesi terbuka pengguna memperbarui tampilan invoice secara realtime. |

---

## Journey 5: Generate Job Submit → Ledger Hold → Capture / Release (Serah Terima Ledger)

Alur ketika pengguna memulai pembuatan karya AI di studio generasi: domain generate meminta verifikasi saldo ke billing, billing melakukan reservasi koin (*hold*), antrean diproses worker, dan diakhiri dengan pemotongan permanen (*capture*) jika sukses atau pengembalian koin utuh (*release*) jika terjadi kegagalan.

### Diagram Alur Interaksi (Journey 5)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pembuat Konten AI
  participant Gen as Generate Studio (/app/generate)
  participant API as Jobs API (apps/api/src/routes/jobs.ts)
  participant Ledger as Ledger Engine (packages/wallet/src/ledger.ts)
  participant DB as PostgreSQL (Prisma)
  participant Worker as Background Worker (apps/worker)

  User->>Gen: Klik tombol "Generate Image" (Biaya: 5 Koin)
  Gen->>API: POST /api/generate { mode: "t2i", prompt: "..." }
  
  API->>Ledger: computeBalance(userId)
  Ledger->>DB: Agregasi SQL SUM posted vs pending hold
  DB-->>Ledger: { available: 10, held: 0, postedNet: 10 }
  API->>Ledger: assertEnoughPoints(available: 10, cost: 5)
  Note over API,Ledger: Lolos verifikasi saldo koin mencukupi

  API->>DB: prisma.job.create({ status: "queued", costPoints: 5 })
  API->>Ledger: holdForJob({ userId, jobId, amount: 5 })
  Ledger->>DB: prisma.ledgerEntry.create({ type: "hold", status: "pending", amount: 5, idempotencyKey: "hold:<jobId>" })
  Ledger->>Ledger: refreshWalletCache(userId)
  Note over Ledger: Saldo available menjadi 5, held menjadi 5
  API-->>Gen: 202 Accepted { jobId: "job-123", status: "queued" }

  Worker->>DB: Ambil pekerjaan "job-123" dari antrean
  Worker->>Worker: Eksekusi inferensi model AI upstream

  alt Skenario A: Generasi Sukses
    Worker->>DB: prisma.job.update({ status: "succeeded" })
    Worker->>Ledger: captureJob({ userId, jobId: "job-123", amount: 5 })
    activate Ledger
    Ledger->>DB: BEGIN TRANSACTION (Pessimistic Lock)
    Ledger->>DB: SELECT "userId" FROM "Wallet" WHERE "userId" = $userId FOR UPDATE
    Ledger->>DB: UPDATE "LedgerEntry" SET status="void" WHERE idempotencyKey="hold:job-123"
    Ledger->>DB: INSERT INTO "LedgerEntry" (type="capture", status="posted", amount: 5, idempotencyKey="capture:job-123")
    Ledger->>DB: COMMIT TRANSACTION
    Ledger->>Ledger: refreshWalletCache(userId)
    deactivate Ledger
    Note over Ledger: Saldo available tetap 5, held menjadi 0 (Koin dipotong permanen)
  else Skenario B: Generasi Gagal (Provider Error / Timeout)
    Worker->>DB: prisma.job.update({ status: "failed", errorCode: "W004" })
    Worker->>Ledger: releaseJob({ userId, jobId: "job-123", amount: 5 })
    activate Ledger
    Ledger->>DB: BEGIN TRANSACTION (Pessimistic Lock)
    Ledger->>DB: SELECT "userId" FROM "Wallet" WHERE "userId" = $userId FOR UPDATE
    Ledger->>DB: UPDATE "LedgerEntry" SET status="void" WHERE idempotencyKey="hold:job-123"
    Ledger->>DB: INSERT INTO "LedgerEntry" (type="release", status="posted", amount: 5, idempotencyKey="release:job-123")
    Ledger->>DB: COMMIT TRANSACTION
    Ledger->>Ledger: refreshWalletCache(userId)
    deactivate Ledger
    Note over Ledger: Saldo available kembali menjadi 10, held menjadi 0 (Koin dikembalikan utuh)
  end

  Worker->>Gen: Siarkan status akhir via SSE job events
```

### Rantai Langkah Telusur (Journey 5)

| Langkah | Komponen Aktor | File & Baris Bukti | Deskripsi Operasi & State Change |
|---|---|---|---|
| 1 | Point Sufficiency Check | `packages/wallet/src/ledger.ts:259-263` | Memeriksa ketersediaan saldo via `assertEnoughPoints(available, cost)`; melempar `INSUFFICIENT_POINTS` (`B003`, HTTP 402) jika saldo tidak cukup. |
| 2 | Point Reservation (Hold) | `packages/wallet/src/ledger.ts:177-189` | Memanggil `holdForJob` untuk membuat rekaman `LedgerEntry` bertipe `hold` dengan status `pending` dan kunci `hold:<jobId>`. |
| 3 | Cache Projection Recalculate | `packages/wallet/src/ledger.ts:168-175` | Memperbarui kolom proyeksi `availableCached` pada dompet pengguna melalui agregasi SQL SUM baru. |
| 4 | Capture Idempotency Check | `packages/wallet/src/ledger.ts:191-196` | Memeriksa apakah transaksi pemotongan dengan kunci `capture:<jobId>` sudah pernah diproses sebelumnya. |
| 5 | Capture Atomic Transaction | `packages/wallet/src/ledger.ts:197-223` | Membuka transaksi ber-pessimistic lock, membatalkan entri hold menjadi `void`, dan mencatat mutasi `capture` status `posted`. |
| 6 | Release Idempotency Check | `packages/wallet/src/ledger.ts:225-230` | Memeriksa apakah transaksi pengembalian dengan kunci `release:<jobId>` sudah pernah diproses sebelumnya. |
| 7 | Release Atomic Transaction | `packages/wallet/src/ledger.ts:231-257` | Membuka transaksi ber-pessimistic lock, membatalkan entri hold menjadi `void`, dan mencatat mutasi `release` status `posted`. |
| 8 | Final Wallet Refresh | `packages/wallet/src/ledger.ts:221` & `packages/wallet/src/ledger.ts:255` | Memanggil `refreshWalletCache(userId)` pasca transaksi agar saldo dompet mencerminkan kondisi riil pasca capture/release. |

---

## Journey 6: Pengaduan Kendala Tagihan & Saldo Pelanggan (Zero-Touch Financial Shield)

Alur ketika pengguna mengalami kendala pembayaran atau perbedaan kalkulasi saldo dan mengirimkan tiket bantuan melalui formulir `/app/support` (`POST /customer/support`, kategori `billing` atau `invoice`). Transmisi email murni merupakan pesan satu arah ke helpdesk tanpa memicu mutasi langsung pada database ledger maupun dompet, sehingga integritas finansial tetap terlindungi (Zero-Touch Financial Shield).

### Diagram Alur Interaksi (Journey 6)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna Terautentikasi
  participant Web as Next.js Web (/app/support)
  participant API as Fastify Backend (POST /customer/support)
  participant Mailer as SMTP Transporter (Hostinger SMTPS Port 465)
  participant DB as PostgreSQL (Prisma)
  actor Admin as Tim Helpdesk / Operator Finansial

  User->>Web: Pilih kategori "billing" / "invoice" & kirim aduan
  Web->>API: POST /customer/support { category: "billing", message: "..." }
  Note over API: Identitas diambil mutlak dari session.userId (Anti-IDOR)<br/>Tabel Wallet & LedgerEntry 0 MUTASI
  API->>Mailer: sendSupportEmail(...) via Hostinger SMTPS:465
  Mailer-->>Admin: Email mendarat di support@satulabs.id (Display Name bersih, Reply-To utuh)
  API->>DB: Catat UserActivityLog (SUPPORT_REQUEST_SENT) non-blocking
  API-->>Web: 200 OK { ok: true, transaction_id }
  Note over Admin: Penyesuaian koin hanya dapat dieksekusi secara manual<br/>oleh admin via POST /admin/topup/poin/:userId
```

### Rantai Langkah Telusur (Journey 6)

| Langkah | Komponen Aktor | File & Baris Bukti | Deskripsi Operasi & State Change |
|---|---|---|---|
| 1 | Support Form Submit | `apps/web/views/app/support/support-view.tsx:1-178` | Pengguna memilih kategori `billing` atau `invoice` dan memasukkan detail aduan transaksi. |
| 2 | Fastify Support Handler | `apps/api/src/routes/auth.ts:642-706` | Backend menerima payload via JSON body, mengekstrak user ID dari sesi server, dan memvalidasi rate limit. |
| 3 | Zero-Touch Financial Isolation | `apps/api/src/auth/service.ts:1932-1996` | Tidak ada pemanggilan fungsi mutasi ledger atau perubahan status transaksi invoice. Tabel `Wallet` dan `LedgerEntry` tetap steril. |
| 4 | Mailer Transmission | `apps/api/src/mail/smtp.ts:168-177, 290-355` | Surat bantuan terkirim ke `support@satulabs.id` melalui transporter Hostinger SSL Port 465 dengan sanitasi Display Name bebas `@`. |
| 5 | Non-Blocking Audit | `apps/api/src/auth/service.ts:1984-1992` | Log aktivitas `SUPPORT_REQUEST_SENT` dicatat secara asinkron tanpa memblokir respon HTTP pengguna. |
| 6 | Manual Admin Topup (Optional) | `apps/api/src/routes/admin.ts:408-425` & `apps/api/src/admin/service.ts:666-704` | Jika aduan valid, operator admin menyesuaikan saldo secara manual melalui `/admin/topup/poin/:userId` dengan kunci idempotensi dan log audit. |
