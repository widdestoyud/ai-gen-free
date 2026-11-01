---
doc_type: guardian-review
template_name: guardian-review
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
feature: billing
guardian: guardian-billing
date: 2026-11-01
status: Post-Flight Advisory Review
---

# Guardian Review: `TASK-20261101-EMAIL-ANTISPAM-FIX` — Fitur Dompet Koin & Ledger (Billing)

Tanggal: 2026-11-01 · Guardian: `guardian-billing` · Status: Post-Flight Advisory Review

## Verdict (advisory: AMAN | BERISIKO | BROKEN)

**Verdict**: **AMAN**

> [!NOTE] Sifat Advisory (D7)
> Hasil review ini bersifat penasihat teknis (*advisory*). Keputusan akhir penerimaan dan penggabungan kode berada pada persetujuan manusia di Gerbang Manusia 2.

- **Ringkasan Evaluasi**:
  Implementasi perbaikan pada unit `TASK-20261101-EMAIL-ANTISPAM-FIX` (pembersihan styling preheader low-contrast & tiny font pada `apps/api/src/mail/smtp.ts`, sanitasi Display Name pengirim bantuan pelanggan bebas karakter `@`, serta penyelarasan transporter Hostinger SMTP SSL port 465) telah dievaluasi secara menyeluruh terhadap invariant domain **Dompet Koin & Ledger (Billing)**.
  
  Hasil evaluasi post-flight memastikan:
  1. **Zero-Touch Financial Shield Terjaga Mutlak**: Modul inti buku besar koin `packages/wallet/**` (khususnya `packages/wallet/src/ledger.ts`), router transaksi dompet `apps/api/src/wallet/**`, dan skema database `prisma/schema.prisma` berstatus 100% *untouched* (0 baris berubah). Tidak ada mutasi atau penyesuaian saldo koin otomatis saat tiket pengaduan pelanggan kategori `billing` dikirimkan via `POST /customer/support`.
  2. **Integritas Siklus Ledger Terverifikasi**: Siklus reservasi poin Studio AI `holdForJob` (`pending`), pemotongan permanen `captureJob` (`posted`), dan pelepasan hold `releaseJob` (`posted`) beroperasi normal tanpa regresi. Seluruh pengujian adversarial buku besar (`ledger.adversarial.test.ts` 10/10 pass, termasuk Monte Carlo 20 skenario acak) dan pengujian dompet (`wallet.test.ts` 16/16 pass) lulus 100%.
  3. **Agregasi SQL SUM sebagai Sumber Kebenaran Tunggal**: Perhitungan saldo koin (*available* dan *held*) tetap dihitung murni melalui agregasi SQL SUM entri buku besar riil via fungsi `computeBalance`, tanpa mengandalkan kolom tunggal atau manipulasi artifisial pada cache saldo.
  4. **Kurasi Transfer Manual & Row Locking Serial**: Penguncian baris pesimistik `SELECT "userId" FROM "Wallet" WHERE "userId" = ${userId} FOR UPDATE` pada transaksi persetujuan tagihan manual tetap utuh.
  5. **Bebas Polling Klien (Zero Polling Invariant)**: Perbaikan lapisan SMTP tidak memperkenalkan mekanisme interval polling berkala pada frontend maupun endpoint backend. Seluruh pembaruan status transaksi dan saldo tetap mengandalkan Server-Sent Events (SSE `/api/invoices/events` dan `/admin/invoices/events`).

---

## Temuan + Bukti

| # | Kategori (Invariant / Journey / Pitfall / Kontrak) | Tingkat Keparahan (Kritis / Sedang / Rendah) | Deskripsi Temuan | Bukti Kode (`file:baris`) |
|---|---|---|---|---|
| 1 | **Invariant (Zero-Touch Financial Shield & Nol Mutasi Dompet/Ledger)** | Rendah *(Verifikasi Terjaga)* | Pengiriman formulir bantuan pelanggan `/app/support` (`POST /customer/support`) untuk topik `billing` ("Tagihan & Billing") maupun pengiriman email notifikasi transaksional lainnya murni merupakan aliran perpesanan satu arah. Tidak ada penambahan mutasi pada tabel `Wallet` maupun `LedgerEntry` (Zero Mutation). Tidak ada logika pemotongan, penambahan, atau auto-refund koin. Saldo `available` dan `held` identik sebelum dan sesudah request. | [`apps/api/src/auth/service.ts:1932-1996`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/auth/service.ts#L1932-L1996)<br>[`apps/api/src/routes/auth.ts:680-692`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/routes/auth.ts#L680-L692) |
| 2 | **Invariant (Integritas Siklus Ledger ADR 0008 & Batasan Forbidden Paths)** | Rendah *(Verifikasi Terjaga)* | Modul buku besar koin `packages/wallet/**` dan skema database `prisma/schema.prisma` berstatus 100% *clean* (0 perubahan). Batasan *Forbidden Paths* dipatuhi penuh. Siklus penahanan kredit `holdForJob`, capture definitif saat render AI sukses `captureJob`, dan pelepasan hold saat gagal `releaseJob` berjalan deterministik. Test suite `ledger.adversarial.test.ts` dan `ledger.test.ts` lulus 100% (10/10 pass). | [`packages/wallet/src/ledger.ts:1-265`](file:///home/ubuntu/projects/ai-gen-free/packages/wallet/src/ledger.ts#L1-L265)<br>[`packages/wallet/src/ledger.adversarial.test.ts:1-325`](file:///home/ubuntu/projects/ai-gen-free/packages/wallet/src/ledger.adversarial.test.ts#L1-L325) |
| 3 | **Invariant (Agregasi SQL SUM sebagai Sumber Kebenaran Tunggal Saldo)** | Rendah *(Verifikasi Terjaga)* | Saldo koin Sparks pengguna (*available* dan *held*) tetap bersumber mutlak dari agregasi SQL SUM entri buku besar riil via fungsi `computeBalance`. Nilai `Wallet.availableCached` tidak di-bypass atau dimanipulasi secara artifisial oleh alur email bantuan maupun perbaikan anti-spam. | [`packages/wallet/src/ledger.ts:32-63`](file:///home/ubuntu/projects/ai-gen-free/packages/wallet/src/ledger.ts#L32-L63) |
| 4 | **Invariant (Keutuhan Kurasi Bukti Transfer Manual Administrator & Pessimistic Row Locking)** | Rendah *(Verifikasi Terjaga)* | Alur persetujuan (`approveInvoice`) dan penolakan (`rejectInvoice`) bukti bayar transfer manual oleh administrator tetap berada di bawah isolasi transaksi atomik raw query `SELECT "userId" FROM "Wallet" WHERE "userId" = ${userId} FOR UPDATE`. Nol modifikasi pada file pengendali kurasi finansial admin (`apps/api/src/wallet/service.ts`). Pengujian `wallet.test.ts` lulus 16/16 pass. | [`apps/api/src/wallet/service.ts:103-160`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/wallet/service.ts#L103-L160)<br>[`apps/api/src/wallet/wallet.test.ts:1-120`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/wallet/wallet.test.ts#L1-L120) |
| 5 | **Invariant (Larangan Polling Klien / Zero Polling)** | Rendah *(Verifikasi Terjaga)* | Tidak ada penambahan interval refetch atau polling berkala (`refetchInterval` / `setInterval`) pada antarmuka pengguna (`apps/web`) maupun rute backend pasca pengiriman email bantuan. Seluruh sinkronisasi data transaksi invoice dan saldo koin tetap murni event-driven via Server-Sent Events (`/api/invoices/events` dan `/admin/invoices/events`). | [`apps/api/src/routes/wallet.ts:280-320`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/routes/wallet.ts#L280-L320)<br>[`apps/web/hooks/use-payment.ts:256-277`](file:///home/ubuntu/projects/ai-gen-free/apps/web/hooks/use-payment.ts#L256-L277) |
| 6 | **Kontrak Anti-Spam (Sanitasi Header & Preheader Bebas Spam Trap)** | Rendah *(Penyempurnaan Positif)* | Perubahan pada `apps/api/src/mail/smtp.ts` berhasil mengeliminasi atribut preheader `font-size: 1px`, `line-height: 1px`, dan `color: #0d0f14`, serta mensanitasi Display Name pengirim bantuan via `formatSupportSenderDisplayName` (bebas karakter `@`), sehingga pesan konfirmasi faktur, verifikasi otentikasi billing, dan tiket bantuan keuangan terbebas dari penalti spam filter SpamAssassin `HTML_FONT_LOW_CONTRAST`, `HTML_FONT_TINY`, dan `FROM_NAME_HAS_EMAIL`. | [`apps/api/src/mail/smtp.ts:57-77, 95-98, 294-296`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/mail/smtp.ts#L57-L77)<br>[`apps/api/src/mail/smtp.test.ts:50-62, 99-145`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/mail/smtp.test.ts#L50-L62) |

---

## Rekomendasi

1. **Tindakan Perbaikan Segera**:
   - **Nihil**: Tidak ada tindakan perbaikan kode yang diperlukan untuk domain Dompet Koin & Ledger (Billing). Seluruh batasan finansial, siklus ledger, dan isolasi transaksi atomik terpenuhi 100%.

2. **Mitigasi / Catatan Rilis**:
   - **Verifikasi Variabel Lingkungan SMTP**: Pastikan variabel lingkungan SMTP Hostinger (`SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`) dikonfigurasi dengan benar di environment produksi agar email notifikasi pembayaran, tiket aduan billing, dan OTP login billing terkirim secara reliabel via SSL Implicit.
   - **Observabilitas Event SSE**: Pertahankan arsitektur event-driven bebas polling pada halaman tagihan (`/invoices`) dan dompet (`/app/billing`) dengan memantau konektivitas SSE `/api/invoices/events`.

---

## Pembaruan Vault yang Diperlukan

Tahap `sdlc-doc` (Documentation & Vault Sync) direkomendasikan memperbarui catatan Vault domain Billing berikut:
- [ ] `docs/knowledge/04-billing/Capabilities-And-Boundaries.md`:
  - Perbarui bagian seam pengaduan pelanggan: Dokumentasikan penegasan bahwa pengiriman keluhan transaksi tagihan/koin via form bantuan `/app/support` (`POST /customer/support`, kategori `billing` atau `generate`) terikat secara mutlak pada aturan *Zero-Touch Financial Shield* (nol mutasi langsung pada database ledger/wallet).
- [ ] `docs/knowledge/04-billing/Journey-Flow.md`:
  - Perjelas alur journey penanganan kendala tagihan & saldo: Pengaduan pelanggan dikirimkan murni via pesan email SMTP terenkripsi SSL Hostinger tanpa memicu pengembalian dana atau pembatalan tagihan otomatis; penyesuaian koin hanya dapat dieksekusi secara manual oleh administrator berwenang melalui `/admin/topup/poin/:userId`.
- [ ] `docs/knowledge/04-billing/RCA-And-Pitfalls.md`:
  - Catat mitigasi pitfall: Larangan keras menyematkan automasi kompensasi koin atau mutasi saldo otomatis pada endpoint formulir aduan pengguna (`/customer/support`) guna mencegah celah eksploitasi saldo ilegal.
