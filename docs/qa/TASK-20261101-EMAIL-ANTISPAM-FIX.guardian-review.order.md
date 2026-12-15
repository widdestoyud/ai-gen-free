---
doc_type: guardian-review
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
guardian: guardian-order
date: 2026-11-01
verdict: AMAN
---

# Guardian Review: TASK-20261101-EMAIL-ANTISPAM-FIX — Fitur Katalog Paket & Pembayaran (Order)

Tanggal: 2026-11-01 · Guardian: `guardian-order` · Status: Post-Flight Advisory Review

## Verdict (advisory: AMAN | BERISIKO | BROKEN)

**Verdict**: **AMAN**

> [!NOTE] Sifat Advisory (D7)
> Hasil review ini bersifat penasihat teknis (*advisory*). Keputusan akhir penerimaan dan penggabungan kode berada pada persetujuan manusia di Gerbang Manusia 2.

- **Ringkasan Evaluasi**:
  Implementasi `TASK-20261101-EMAIL-ANTISPAM-FIX` murni berfokus pada pembersihan styling anti-spam layout preheader email, sanitasi Display Name header `From` (`FROM_NAME_HAS_EMAIL`), serta penyesuaian konfigurasi transporter SMTP Hostinger port 465 SSL/TLS pada adapter email (`apps/api/src/mail/smtp.ts`), unit test mailer (`apps/api/src/mail/smtp.test.ts`), dan template environment (`.env.example`).
  
  Berdasarkan evaluasi terhadap git diff dari commit basis `5c6e501101954fe5fad46a904b857bcca9c2d09f` hingga implementasi saat ini, serta verifikasi laporan QA di `docs/qa/TASK-20261101-EMAIL-ANTISPAM-FIX.qa-report.md`:
  1. **Zero Mutation & Zero Regression pada Domain Order**:
     - Tidak ada satu pun berkas kode domain Order yang dimodifikasi oleh unit kerja ini. Modul rute pembayaran (`apps/api/src/routes/payment.ts`), rute dompet (`apps/api/src/routes/wallet.ts`), katalog paket (`apps/api/src/wallet/catalog.ts`), service inisiasi/pelunasan pembayaran (`apps/api/src/wallet/payment.ts`, `apps/api/src/wallet/service.ts`), registry gateway (`apps/api/src/wallet/gateway-registry.ts`), seluruh provider gateway di `packages/providers-*` (Midtrans, Xendit, DANA, DOKU), skema database `prisma/schema.prisma`, serta UI checkout di `apps/web/views/checkout/*` dan order di `apps/web/views/app/order/*` berada dalam kondisi 100% utuh tanpa perubahan.
  2. **Integritas Invariant Pembayaran Terlindungi Penuh**:
     - *Server-Side Truth*: Nominal Rupiah (`amountIdr`) dan kuota koin (`points`) tetap bersumber mutlak dari server database via `findPackage(packageId)`.
     - *Webhook Cryptographic Verification*: Tanda tangan notifikasi webhook (SHA-512 Midtrans, Token Xendit, RSA-SHA256 DANA, HMAC-SHA256 DOKU) tetap diverifikasi menggunakan `crypto.timingSafeEqual` secara konstan.
     - *Pessimistic Locking & Idempotensi*: Transaksi atomik Prisma dengan klausa `SELECT ... FOR UPDATE` pada tabel `Wallet` dan idempotency key `gateway:${invoiceId}` tetap aktif menjaga pencegahan kredit ganda (zero double-credit).
     - *Validasi Bukti Bayar Manual*: Batas ukuran 5 MB dan whitelist MIME terdaftar (JPEG/PNG/WEBP/PDF) pada `POST /invoices/:id/proof` tetap ditegakkan secara ketat.
     - *Finite State Machine Invoice*: Pengiriman pengaduan pelanggan topik invoice melalui `/app/support` (`POST /customer/support`) murni merupakan transmisi email satu arah ke helpdesk, tanpa mengubah status tagihan invoice (`unpaid`, `awaiting_review`, `paid`, `rejected`, `expired`, `canceled`) secara sepihak.
  3. **Preservasi Fungsionalitas Triage Tiket Kendala Invoice & Deliverabilitas Kotak Masuk**:
     - Header `Reply-To` pada pengiriman email bantuan topik `invoice` tetap terisi presisi dengan alamat email asli pelanggan (`cleanUserEmail`). Sanitasi Display Name (`formatSupportSenderDisplayName`) mengeliminasi karakter `@` dari nama pengirim (`"Ahmad Dahlan via SatuLabs"` atau `"budi.santoso via SatuLabs"`), sehingga email keluhan kendala pembayaran/tagihan dipastikan lolos filter spam dan mendarat di Inbox helpdesk `support@satulabs.id`.
  4. **Hasil Pengujian Komprehensif**:
     - Seluruh suite pengujian domain order dan provider gateway (`packages/providers-midtrans`, `packages/providers-doku`, `apps/api/src/wallet/wallet.test.ts`) lulus 100% (31/31 pass).
     - Suite pengujian mailer (`apps/api/src/mail/smtp.test.ts`) lulus 100% (19/19 pass).
     - Suite pengujian web frontend (`apps/web`) lulus 100% (66/66 pass).
     - Seluruh 11 skenario pengujian QA dan 7 platform mandatory cases dinyatakan PASS tanpa regresi.

---

## Temuan + Bukti

| # | Kategori (Invariant / Journey / Pitfall / Kontrak) | Tingkat Keparahan (Kritis / Sedang / Rendah) | Deskripsi Temuan | Bukti Kode (`file:baris`) |
|---|---|---|---|---|
| 1 | **Invariant (Server-Side Truth & Zero Mutation Domain Order)** | Rendah (AMAN) | Seluruh kalkulasi harga Rupiah dan poin koin terlindungi di lapisan database server via `findPackage(packageId)`. Tidak ada perubahan pada skema `TopupPackage` maupun `Invoice`, dan tidak ada pembacaan nominal dari payload klien. | [`apps/api/src/wallet/service.ts:103-119`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/wallet/service.ts#L103-L119)<br>[`apps/api/src/wallet/payment.ts:366-374`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/wallet/payment.ts#L366-L374) |
| 2 | **Kontrak & Seam Interface (Preservasi `Reply-To` & Sanitasi Display Name Tiket Invoice)** | Rendah (AMAN) | Pengiriman email bantuan pelanggan topik pembayaran (`category: "invoice"`) memformat Display Name pengirim tanpa karakter `@` (`formatSupportSenderDisplayName`), sementara header `Reply-To` dipertahankan mutlak mengarah ke email asli pelanggan (`cleanUserEmail`) untuk menjamin kelancaran penanganan komplain invoice tanpa terblokir filter spam. | [`apps/api/src/mail/smtp.ts:57-77`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/mail/smtp.ts#L57-L77)<br>[`apps/api/src/mail/smtp.ts:291-304`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/mail/smtp.ts#L291-L304)<br>[`apps/api/src/mail/smtp.test.ts:99-145`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/mail/smtp.test.ts#L99-L145) |
| 3 | **Invariant (Isolasi Mutlak Finite State Machine Invoice)** | Rendah (AMAN) | Endpoint `POST /customer/support` murni bertindak sebagai agen penerusan email satu arah dan pencatatan audit log non-blocking. Status tagihan invoice pelanggan di database PostgreSQL tetap steril dari manipulasi sepihak. | [`apps/api/src/auth/service.ts:1932-1996`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/auth/service.ts#L1932-L1996)<br>[`apps/api/src/routes/auth.ts:680-692`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/routes/auth.ts#L680-L692) |
| 4 | **Invariant (Timing-Safe Webhook Verification & Idempotency Key)** | Rendah (AMAN) | Pustaka adapter gateway pembayaran (Midtrans, Xendit, DANA, DOKU) tetap memverifikasi digest/signature secara constant-time (`crypto.timingSafeEqual`). Mekanisme pelunasan transaksi tetap dilindungi pessimistic lock `SELECT ... FOR UPDATE` dan kunci idempotensi `gateway:${invoiceId}`. | [`packages/providers-midtrans/src/signature.ts:50-57`](file:///home/ubuntu/projects/ai-gen-free/packages/providers-midtrans/src/signature.ts#L50-L57)<br>[`apps/api/src/wallet/payment.ts:288-315`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/wallet/payment.ts#L288-L315) |
| 5 | **Invariant (Validasi Berkas Bukti Transfer Manual)** | Rendah (AMAN) | Alur pembayaran manual via `POST /invoices/:id/proof` tetap menerapkan batasan ketat: batas ukuran 5 MB, verifikasi ekstensi/MIME terdaftar, dan penyimpanan aman ke Object Storage tanpa regresi. | [`apps/api/src/wallet/service.ts:416-425`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/wallet/service.ts#L416-L425)<br>[`apps/api/src/routes/wallet.ts:240-273`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/routes/wallet.ts#L240-L273) |
| 6 | **Journey & Eksekusi Pengujian (Order & Provider Suite 100% Pass)** | Rendah (AMAN) | Seluruh 31 tes pada domain order/wallet dan provider gateway (Midtrans Snap & DOKU) dieksekusi dan lulus 100% tanpa error (`31 passed, 0 failed, 918ms`). Tidak ditemukan efek samping terhadap alur checkout maupun gateway online. | [`apps/api/src/wallet/wallet.test.ts:1-250`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/wallet/wallet.test.ts#L1-L250)<br>[`packages/providers-midtrans/src/midtrans-snap.test.ts:1-120`](file:///home/ubuntu/projects/ai-gen-free/packages/providers-midtrans/src/midtrans-snap.test.ts#L1-L120) |
| 7 | **Batasan Integritas Arsitektur (Zero-Touch Forbidden Paths)** | Rendah (AMAN) | Berkas rute pembayaran (`apps/api/src/routes/payment.ts`), modul gateway di `apps/api/src/wallet/*`, pustaka gateway `packages/providers-*`, skema database `prisma/schema.prisma`, serta tampilan frontend `apps/web/views/checkout/*` dan `apps/web/views/app/order/*` 100% steril dari perubahan pada unit ini. | `apps/api/src/routes/payment.ts`<br>`apps/api/src/wallet/*`<br>`prisma/schema.prisma` |

---

## Rekomendasi

1. **Tindakan Perbaikan Segera**:
   - Tidak ada perbaikan yang diperlukan untuk domain Order. Seluruh invariant domain terpenuhi, zero mutation terverifikasi, dan integrasi pengiriman email bantuan pembayaran berfungsi optimal.
2. **Mitigasi / Catatan Rilis**:
   - Tim helpdesk/operasional yang memantau inbox `support@satulabs.id` dapat langsung melakukan reply pada email tiket kendala pembayaran bertopik `[Bantuan: Pembayaran & Invoice] - user@domain.com` karena header `Reply-To` secara konsisten terhubung langsung ke alamat email pelanggan yang terverifikasi sesi.

---

## Pembaruan Vault yang Diperlukan

- [ ] `docs/knowledge/03-order/Modules-And-Endpoints.md`: Tidak ada perubahan rute atau model order pada unit kerja ini.
- [ ] `docs/knowledge/03-order/Journey-Flow.md`: Alur Journey 1–5 tetap beroperasi normal tanpa perubahan langkah.
- [ ] `docs/knowledge/03-order/Capabilities-And-Boundaries.md`: Tidak ada perubahan batas atau kode error baru domain Order.
- [ ] `docs/knowledge/03-order/RCA-And-Pitfalls.md`: Tidak ada insiden atau pitfall baru yang terkait dengan domain Order.
