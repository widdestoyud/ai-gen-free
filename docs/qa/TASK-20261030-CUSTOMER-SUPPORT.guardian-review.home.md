---
doc_type: guardian-review
unit_id: TASK-20261030-CUSTOMER-SUPPORT
feature: home
guardian: guardian-home
date: 2026-10-30
status: Post-Flight Advisory Review
---

# Guardian Review: TASK-20261030-CUSTOMER-SUPPORT — Fitur Home & Telemetry

Tanggal: 2026-10-30 · Guardian: `guardian-home` · Status: Post-Flight Advisory Review

## Verdict (advisory: AMAN | BERISIKO | BROKEN)

**Verdict**: **`AMAN`**

> [!NOTE] Sifat Advisory (D7)
> Hasil review ini bersifat penasihat teknis (*advisory*). Keputusan akhir penerimaan dan penggabungan kode berada pada persetujuan manusia di Gerbang Manusia 2.

- **Ringkasan Evaluasi**:
  Implementasi unit `TASK-20261030-CUSTOMER-SUPPORT` pada domain Home & Telemetry telah diperiksa secara komprehensif terhadap basis commit `eae82a680dc2fcff1df76836e1b11269878a8766` hingga HEAD, serta diverifikasi silang dengan laporan QA di `docs/qa/TASK-20261030-CUSTOMER-SUPPORT.qa-report.md`. Seluruh invariant domain Home & Telemetry terjaga dengan sangat baik:
  1. **Non-Blocking Observability**: Pencatatan aktivitas audit `SUPPORT_REQUEST_SENT` pada `apps/api/src/auth/service.ts:1984-1992` dipanggil secara asinkron non-blocking (`void recordUserActivity(...)`), dibungkus dalam blok try-catch internal pada `apps/api/src/activity/service.ts:16-49`, dan terbukti tidak menggagalkan response HTTP 200 kepada pelanggan ketika terjadi anomali DB.
  2. **Integrasi Admin User Activity**: Aksi `SUPPORT_REQUEST_SENT` telah didaftarkan pada kamus label `ACTIVITY_LABELS` (`apps/web/lib/admin.ts:95-96`) dengan teks `"Kirim Tiket Bantuan"`, dikenali pada filter dropdown `FILTER_ACTIONS`, dan diberikan badge visual berwarna `"cyan"` pada `apps/web/views/admin/users/components/user-activity-table.tsx:30,34`.
  3. **Zero Schema Migration**: Tidak ada penambahan tabel atau kolom baru pada `prisma/schema.prisma`. Pencatatan audit memanfaatkan entitas `UserActivityLog` yang sudah ada dengan kolom `metadata` JSON untuk rincian kategori dan ukuran pesan.
  4. **Keutuhan Halaman Publik & Telemetry**: Halaman beranda (`/`, `/landing-page`), daftar harga (`/pricing`), syarat ketentuan (`/terms`), kebijakan privasi (`/privacy`), panel jejak audit (`/admin/audit`), serta daemon sinkronisasi Telemetry tidak mengalami regresi struktural maupun fungsional.
  5. **Navigasi Shell & Kepatuhan Arsitektur**: Menu navigasi "Bantuan & Pengaduan" ditempatkan tepat di bawah menu Bahasa dan di atas Menu Divider tombol Keluar pada `apps/web/components/app-workspace.tsx:283-294`, dilengkapi event `onClick={() => close()}` untuk penutupan drawer mobile, bebas 100% dari inline style `style={{ ... }}` (ADR 0011), mengisolasi logika ke custom hook `useSupport` (ADR 0013), menggunakan JSON body payload murni (ADR 0016), dan memetakan endpoint BFF secara eksplisit (ADR 0017).

---

## Temuan + Bukti

| # | Kategori (Invariant / Journey / Pitfall / Kontrak) | Tingkat Keparahan (Kritis / Sedang / Rendah) | Deskripsi Temuan | Bukti Kode (`file:baris`) |
|---|---|---|---|---|
| 1 | Invariant (Non-Blocking Logging) | Rendah (Konfirmasi Kepatuhan) | Pemanggilan logging aktivitas pengguna `SUPPORT_REQUEST_SENT` dieksekusi secara *fire-and-forget* (`void recordUserActivity(...)`) dengan penanganan error internal di dalam `apps/api/src/activity/service.ts`. Jika database log mengalami lock atau kegagalan relasi, transaksi pengiriman bantuan pelanggan tetap sukses (HTTP 200). | `apps/api/src/auth/service.ts:1984-1992`<br>`apps/api/src/activity/service.ts:45-48`<br>`apps/api/src/auth/support.test.ts:70-76` |
| 2 | Kontrak (Admin Activity Table) | Rendah (Konfirmasi Kepatuhan) | Aksi audit `SUPPORT_REQUEST_SENT` dipetakan ke label `"Kirim Tiket Bantuan"` pada `ACTIVITY_LABELS` dan didaftarkan pada opsi filter dropdown riwayat aktivitas pengguna admin dengan badge color `"cyan"`. | `apps/web/lib/admin.ts:95-96`<br>`apps/web/views/admin/users/components/user-activity-table.tsx:30,34` |
| 3 | Invariant (Zero Schema Change) | Rendah (Konfirmasi Kepatuhan) | Operasi pencatatan bantuan pelanggan memanfaatkan tabel eksisting `UserActivityLog` tanpa memodifikasi skema Prisma (`prisma/schema.prisma`), menjaga integritas data model platform. | `prisma/schema.prisma:394-413`<br>`apps/api/src/activity/service.ts:30-44` |
| 4 | Journey (Sidebar Navigation UX) | Rendah (Konfirmasi Kepatuhan) | Tautan menu menuju `/app/support` ditempatkan tepat di bawah item menu Bahasa pada dropdown profil akun di sidebar `AppWorkspace`. Dilengkapi event `onClick={() => close()}` yang menjamin drawer navigasi tertutup otomatis saat diakses dari perangkat mobile/tablet. | `apps/web/components/app-workspace.tsx:283-294` |
| 5 | Pitfall (Anti-Vendor Leak & Anti-IDOR) | Rendah (Konfirmasi Kepatuhan) | Seluruh antarmuka `/app/support`, layout email, dan kamus i18n steril 100% dari kebocoran nama vendor AI upstream (Siray, Fal, OpenAI, Flux, Wan, dll.). Identitas akun pengirim diambil mutlak dari cookie sesi server (`session.userId`) dan bukan dari body payload klien. | `apps/api/src/routes/auth.ts:648-690`<br>`apps/api/src/auth/service.ts:1936-1950`<br>`apps/web/messages/id.json:979-995` |

---

## Rekomendasi

1. **Tindakan Perbaikan Segera**:
   - Tidak ada tindakan perbaikan pemblokir (*zero blockers*). Seluruh kriteria penerimaan PRD, invariant platform, dan skenario uji QA telah terpenuhi secara paripurna.
2. **Mitigasi / Catatan Rilis**:
   - Pastikan variabel lingkungan `SUPPORT_EMAIL` terkonfigurasi pada server produksi (default ke `support@satulabs.id`).
   - Pada pembaruan dokumentasi akhir (`sdlc-doc`), lakukan pembaruan matriks kepemilikan halaman di `docs/knowledge/00-MOC.md` dan penambahan rincian aksi `SUPPORT_REQUEST_SENT` pada dokumen kapabilitas domain Home & Telemetry.

---

## Pembaruan Vault yang Diperlukan

Tahap doc-sync pasca-Gerbang Manusia 2 disarankan memperbarui referensi berikut:
- [ ] `docs/knowledge/00-MOC.md`: Daftarkan rute halaman `/app/support` (konsumen) dan rute API `POST /customer/support` (konsumen lintas-domain).
- [ ] `docs/knowledge/01-home/Modules-And-Endpoints.md`: Dokumentasikan aksi audit `SUPPORT_REQUEST_SENT` pada daftar aktivitas yang dikonsumsi oleh `UserActivityTable` (`apps/web/views/admin/users/components/user-activity-table.tsx`).
- [ ] `docs/knowledge/01-home/Journey-Flow.md`: Tambahkan catatan pada Journey 3 (Langkah 1 & Langkah 7) mengenai event pengiriman bantuan pelanggan.
- [ ] `docs/knowledge/01-home/Capabilities-And-Boundaries.md`: Catat aksi `SUPPORT_REQUEST_SENT` sebagai salah satu event terdaftar pada observabilitas aktivitas pengguna.
