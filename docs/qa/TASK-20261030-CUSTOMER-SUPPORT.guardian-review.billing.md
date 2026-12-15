---
doc_type: guardian-review
unit_id: TASK-20261030-CUSTOMER-SUPPORT
guardian: guardian-billing
date: 2026-10-30
verdict: AMAN
---

# Guardian Review: TASK-20261030-CUSTOMER-SUPPORT — Zero-Touch Financial Shield, Keutuhan Kanal SSE, dan Isolasi Mutasi Dompet Koin (Billing)

Tanggal: 2026-10-30 · Guardian: `guardian-billing` · Status: Post-Flight Advisory Review

## Verdict (advisory: AMAN | BERISIKO | BROKEN)

**Verdict**: **AMAN**

> [!NOTE] Sifat Advisory (D7)
> Hasil review ini bersifat penasihat teknis (*advisory*). Keputusan akhir penerimaan dan penggabungan kode berada pada persetujuan manusia di Gerbang Manusia 2.

- **Ringkasan Evaluasi**:
  Implementasi halaman dan endpoint bantuan pelanggan terautentikasi (`/app/support` & `POST /customer/support`) pada unit kerja `TASK-20261030-CUSTOMER-SUPPORT` telah ditinjau secara ketat dari perspektif integritas finansial, proteksi saldo koin Sparks, isolasi buku besar (*ledger*), keutuhan koneksi Server-Sent Events (SSE), serta aturan keras platform (AGENTS.md & ADR).

  Hasil audit kode dan peninjauan laporan uji QA (`docs/qa/TASK-20261030-CUSTOMER-SUPPORT.qa-report.md`) membuktikan:
  1. **Zero-Touch Financial Shield 100% Terpenuhi**: Modul inti buku besar `packages/wallet/**` (khususnya `packages/wallet/src/ledger.ts`), rute dompet `apps/api/src/routes/wallet.ts`, dan skema database tabel finansial (`Wallet`, `LedgerEntry`, `Invoice` pada `prisma/schema.prisma`) terbukti **100% tidak disentuh dan tidak mengalami mutasi saldo**. Tidak ada pemotongan, penahanan (*hold*), pelepasan (*release*), maupun kredit saldo otomatis pada alur bantuan, termasuk saat pelanggan memilih kategori keluhan `billing` ("Tagihan & Billing") atau `generate` ("Render & Pemotongan Saldo").
  2. **Keutuhan Kanal Realtime SSE `/api/invoices/events`**: Listener SSE pada `apps/web/components/app-workspace.tsx:67-101` tetap utuh, stabil, dan terisolasi dengan dependensi tunggal `[queryClient]`. Navigasi pengguna menuju `/app/support` yang berada di dalam shell `AppWorkspace` tidak memicu re-mount atau pemutusan stream event realtime.
  3. **Bebas Polling Klien (Zero Polling - ADR 0018)**: Baik hook controller `useSupport` (`apps/web/hooks/use-support.ts`) maupun tampilan antarmuka `support-view.tsx` tidak menggunakan `setInterval` atau `refetchInterval`. Pengambilan data profil pengguna menggunakan cache TanStack Query dengan `staleTime: 30000` tanpa polling periodik.
  4. **Pencegahan Celah IDOR & Anti-Spoofing Finansial (ADR 0014 & ADR 0016)**: Backend mengabaikan seluruh atribut identitas (`userId`, `email`, `points`, `amount`, dll.) yang disisipkan klien pada body request JSON. Identitas diambil mutlak dari cookie sesi server (`session.userId`), mencegah pengajuan komplain finansial palsu atas nama akun lain.
  5. **Zero Financial Database Load di Halaman Support**: Halaman `/app/support` tidak mengeksekusi kueri daftar invoice atau daftar mutasi koin (`Invoice` / `LedgerEntry`) ke database untuk dropdown referensi, sehingga tidak menimbulkan beban kueri finansial dan sepenuhnya mematuhi ADR 0018.

---

## Temuan + Bukti

| # | Kategori (Invariant / Journey / Pitfall / Kontrak) | Tingkat Keparahan (Kritis / Sedang / Rendah) | Deskripsi Temuan | Bukti Kode (`file:baris`) |
|---|---|---|---|---|
| 1 | **Invariant (Zero-Touch Financial Shield)** | Rendah (AMAN) | Endpoint backend `POST /customer/support` dan service `submitSupportRequest` sama sekali tidak mengimpor atau memanggil modul `packages/wallet` maupun tabel `Wallet`, `LedgerEntry`, dan `Invoice`. Alur komplain murni mengirim email via `EmailPort` dan mencatat jejak non-blocking ke `UserActivityLog` (`SUPPORT_REQUEST_SENT`). Tidak ada auto-refund, pembatalan invoice otomatis, atau manipulasi poin koin. | [`apps/api/src/auth/service.ts:1928-1996`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/auth/service.ts#L1928-L1996)<br>[`apps/api/src/routes/auth.ts:642-706`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/routes/auth.ts#L642-L706) |
| 2 | **Invariant (Keutuhan Realtime SSE `/api/invoices/events`)** | Rendah (AMAN) | Blok `useEffect` pada shell workspace yang mengelola koneksi SSE `/api/invoices/events` dipertahankan utuh tanpa perubahan konfigurasi atau penambahan dependensi baru (`deps: [queryClient]`). Event realtime `invoice_updated` tetap secara otomatis menginvalidasi query cache `wallet`, `billingLedger`, dan `orderInvoices` saat ada pembaruan saldo dari admin atau gateway. | [`apps/web/components/app-workspace.tsx:67-101`](file:///home/ubuntu/projects/ai-gen-free/apps/web/components/app-workspace.tsx#L67-L101) |
| 3 | **Invariant (Larangan Klien Polling - ADR 0018 & AGENTS.md)** | Rendah (AMAN) | Audit kode pada `apps/web/hooks/use-support.ts` dan `apps/web/views/app/support/support-view.tsx` menunjukkan **0 kemunculan** fungsi `setInterval`, `setTimeout` rekursif, atau opsi `refetchInterval`. Sinkronisasi saldo koin di kartu profil bawah sidebar (`app-workspace.tsx:180-182`) murni bersifat *event-driven* lewat SSE. | [`apps/web/hooks/use-support.ts:1-135`](file:///home/ubuntu/projects/ai-gen-free/apps/web/hooks/use-support.ts#L1-L135)<br>[`apps/web/views/app/support/support-view.tsx:1-178`](file:///home/ubuntu/projects/ai-gen-free/apps/web/views/app/support/support-view.tsx#L1-L178) |
| 4 | **Kontrak & Desain UI (Navigasi Menu Sidebar & Isolasi Komponen)** | Rendah (AMAN) | Item menu "Bantuan & Pengaduan" (`t("support")`) disisipkan tepat di bawah menu Bahasa dan tepat di atas `Menu.Divider` tombol Keluar. Dilengkapi penanganan `onClick={() => close()}` untuk memastikan drawer mobile tertutup dengan baik. Komponen tidak menggunakan style inline `style={{ ... }}` sesuai ADR 0011. | [`apps/web/components/app-workspace.tsx:283-294`](file:///home/ubuntu/projects/ai-gen-free/apps/web/components/app-workspace.tsx#L283-L294) |
| 5 | **Pitfall Mitigasi (Pencegahan Query Finansial Berat di Halaman Support)** | Rendah (AMAN) | Sesuai keputusan produk, formulir `/app/support` menyediakan 5 opsi topik terstandarisasi (`invoice`, `billing`, `generate`, `account`, `other`) dengan panduan placeholder dinamis, tanpa menarik daftar invoice atau riwayat ledger pengguna dari database. Hal ini mengeliminasi risiko N+1 query dan pelanggaran paginasi server-side pada domain billing. | [`apps/web/views/app/support/support-view.tsx:42-53, 125-135`](file:///home/ubuntu/projects/ai-gen-free/apps/web/views/app/support/support-view.tsx#L42-L53) |
| 6 | **Audit & Rate Limiting Finansial Protektif** | Rendah (AMAN) | Permintaan pengaduan dilindungi oleh rate limit Redis 5x per 30 menit (`ratelimit:support:user:${userId}`). Pengiriman parameter yang tidak valid ditolak dengan HTTP 400 tanpa memotong kuota rate limit. Jejak pengiriman dicatat ke `UserActivityLog` dengan aksi `SUPPORT_REQUEST_SENT` yang dapat dipantau oleh admin di `/admin/users`. | [`packages/core/src/config/rate-limit.config.ts:112-130`](file:///home/ubuntu/projects/ai-gen-free/packages/core/src/config/rate-limit.config.ts#L112-L130)<br>[`apps/api/src/auth/service.ts:1952-1960, 1984-1992`](file:///home/ubuntu/projects/ai-gen-free/apps/api/src/auth/service.ts#L1952-L1960) |

---

## Rekomendasi

1. **Tindakan Perbaikan Segera**:
   - **NIL**: Tidak ada tindakan perbaikan yang diperlukan pada domain Dompet Koin & Ledger (Billing). Seluruh batasan arsitektur finansial, zero mutation shield, dan saluran SSE terpenuhi secara sempurna.
2. **Mitigasi / Catatan Rilis**:
   - Tim Support/Operasional yang menerima keluhan berkategori `billing` atau `invoice` di `support@satulabs.id` harus diingatkan bahwa penyesuaian saldo manual pengguna atau pembatalan tagihan harus tetap dilakukan secara legal melalui panel kurasi admin (`/admin/invoices` atau `POST /admin/topup/poin/:userId`), bukan dengan intervensi langsung pada database produksi.

---

## Pembaruan Vault yang Diperlukan

- [ ] `docs/knowledge/04-billing/Modules-And-Endpoints.md`: Tidak ada endpoint baru pada domain billing (`POST /customer/support` adalah domain `auth`/`home`). Catat bahwa `/app/support` beroperasi di bawah shell `AppWorkspace` sebagai konsumen pasif saldo.
- [ ] `docs/knowledge/04-billing/Capabilities-And-Boundaries.md`: Tegaskan invariant Zero-Touch Financial Shield pada saluran pengaduan pelanggan.
- [ ] `docs/knowledge/04-billing/Journey-Flow.md`: Tidak ada perubahan alur siklus buku besar (*ledger*); siklus *hold → capture | release* tetap utuh dan independen dari pengaduan bantuan.
- [ ] `docs/knowledge/04-billing/RCA-And-Pitfalls.md`: Catat mitigasi bahwa formulir bantuan tidak mengambil daftar referensi tagihan otomatis dari database guna mencegah overhead kueri non-paginasi.
