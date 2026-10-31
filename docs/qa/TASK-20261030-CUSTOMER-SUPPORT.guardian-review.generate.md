---
doc_type: guardian-review
unit_id: TASK-20261030-CUSTOMER-SUPPORT
guardian: guardian-generate
date: 2026-10-30
verdict: AMAN
---

# Guardian Review: TASK-20261030-CUSTOMER-SUPPORT — Fitur Pusat Bantuan & Pengaduan Pelanggan Terautentikasi (`/app/support`)

Tanggal: 2026-10-30 · Guardian: `guardian-generate` · Status: Post-Flight Advisory Review

## Verdict (advisory: AMAN | BERISIKO | BROKEN)

**Verdict**: **AMAN**

> [!NOTE] Sifat Advisory (D7)
> Hasil review ini bersifat penasihat teknis (*advisory*). Keputusan akhir penerimaan dan penggabungan kode berada pada persetujuan manusia di Gerbang Manusia 2.

- **Ringkasan Evaluasi**:
  Implementasi unit `TASK-20261030-CUSTOMER-SUPPORT` sepenuhnya menghormati dan menjaga seluruh batas serta invariant domain Studio AI, Eksekusi Job & Media Library (`guardian-generate`). 
  1. **Sterilisasi Nama Vendor & Model Upstream**: Audit string regex pada view presentasi (`support-view.tsx`), hook controller (`use-support.ts`), dan kamus lokalisasi (`apps/web/messages/id.json` & `en.json`) membuktikan **0 kemunculan** nama vendor/model upstream (Siray, Fal.ai, OpenAI, Flux, Seedance, Seedream, Wan, Qwen, ByteDance, Alibaba). Placeholder kategori `generate` memandu pengguna memasukkan ID Job secara mandiri tanpa menyebut nama model hulu (`AGENTS.md:104`).
  2. **Isolasi Penuh Antrean BullMQ Worker**: Alur pengiriman tiket bantuan via `POST /customer/support` memanggil `EmailPort` (`apps/api/src/mail/smtp.ts`) secara langsung dan mencatat jejak audit non-blocking ke `UserActivityLog`. Tidak ada pekerjaan yang dimasukkan ke antrean BullMQ `generate` (`apps/worker/src/index.ts`), sehingga throughput dan latensi worker inferensi AI sama sekali tidak terganggu.
  3. **Integritas Batas 1 Job Aktif (HTTP 409 `JOB_IN_PROGRESS`) & Cooldown**: Proteksi konkurensi inferensi di `apps/api/src/jobs/service.ts:70,117` dan siklus cooldown di `apps/worker/src/process-job.ts:392,432` tetap utuh. Pengiriman pengaduan pelanggan tidak memutasi `user.nextGenerateAt`, tidak mengubah status pekerjaan di database, serta tidak menyentuh penahanan/pemotongan kredit koin (`holdForJob`/`captureJob`/`releaseJob`).
  4. **Zero Auto-Fetch Riwayat Job**: Halaman `/app/support` tidak mengeksekusi query otomatis ke tabel `Job` (`GET /customer/generated-lists` atau `GET /customer/library`), sepenuhnya menaati hasil Grilling #2 & #4 untuk menghindari lonjakan beban pembacaan DB.
  5. **Keutuhan Navigasi Shell & Koneksi Realtime**: Penambahan tautan menu Bantuan di `apps/web/components/app-workspace.tsx:283-294` menutup drawer mobile secara otomatis (`onClick={() => close()}`) tanpa merusak koneksi Server-Sent Events (`/api/invoices/events`), tracking asinkron studio (`useGenerateStudio`), maupun aturan anti-inline style (ADR 0011).

---

## Temuan + Bukti

| # | Kategori (Invariant / Journey / Pitfall / Kontrak) | Tingkat Keparahan | Deskripsi Temuan | Bukti Kode (`file:baris`) |
|---|---|---|---|---|
| 1 | **Invariant (Sterilisasi Vendor/Model Upstream)** | Rendah (AMAN) | Teks UI, opsi kategori `generate` ("Render AI & Pemotongan Saldo" / "AI Render & Balance Deduction"), dan placeholder dinamis tidak mengekspos nama provider upstream. Contoh input yang diberikan bersifat abstrak dan netral (`Job ID cmt...`), mematuhi aturan platform `AGENTS.md:104`. | `apps/web/messages/id.json:989,996`, `apps/web/messages/en.json:989,996`, `apps/web/views/app/support/support-view.tsx:45,50` |
| 2 | **Invariant (Isolasi Antrean Worker BullMQ)** | Rendah (AMAN) | Endpoint `POST /customer/support` menangani pengiriman pesan secara langsung melalui `EmailPort` dan mencatat `UserActivityLog`. Antrean inferensi kritis `generate` di BullMQ tidak disentuh atau dibebani oleh tugas email bantuan pelanggan. | `apps/api/src/routes/auth.ts:680-691`, `apps/api/src/auth/service.ts:1962-1994`, `apps/worker/src/index.ts:100-151` |
| 3 | **Invariant (Batas 1 Job Aktif 409 & Cooldown Pasca-Sukses)** | Rendah (AMAN) | Mekanisme proteksi inferensi paralel (HTTP 409 `B001` `JOB_IN_PROGRESS`) dan aturan cooldown sukses (12 jam) tetap berjalan tanpa gangguan. Job gagal tetap memicu pelepasan kredit (`releaseJob`) tanpa menerapkan cooldown. Pengaduan bantuan pelanggan sama sekali tidak mengubah `user.nextGenerateAt`. | `apps/api/src/jobs/service.ts:70,117`, `apps/worker/src/process-job.ts:392,432`, `apps/api/src/auth/service.ts:1928-1996` |
| 4 | **Kontrak (Zero Auto-Fetch Daftar Job / Nol DB Query)** | Rendah (AMAN) | Halaman `/app/support` hanya mengambil profil pengguna (`queryKeys.customerProfile()`, `staleTime: 30000`) untuk keperluan tampilan banner read-only. Tidak ada pemanggilan API riwayat inferensi (`/api/jobs` atau `/api/library`) saat membuka formulir bantuan. | `apps/web/hooks/use-support.ts:34-45` |
| 5 | **Journey (Keutuhan Shell Navigasi `AppWorkspace`)** | Rendah (AMAN) | Tautan Bantuan ditempatkan dengan presisi di bawah menu Bahasa dan di atas Menu Divider tombol Keluar pada dropdown akun sidebar. Drawer mobile tertutup secara reaktif via `close()` saat tautan diklik, dan koneksi SSE `/api/invoices/events` pada level shell tetap stabil. | `apps/web/components/app-workspace.tsx:68-80,283-294` |
| 6 | **Kontrak (Mantine CSS Modules & Bebas Inline Style)** | Rendah (AMAN) | Komponen `SupportPageView` 100% bebas dari atribut `style={{ ... }}` (ADR 0011). Seluruh tata letak dan tipografi menggunakan Mantine style props dan class dari `support.module.css`. | `apps/web/views/app/support/support-view.tsx:1-178`, `apps/web/views/app/support/support.module.css:1-22` |

---

## Rekomendasi

1. **Tindakan Perbaikan Segera**:
   - Tidak ada isu yang memblokir. Seluruh pengujian otomatis (255 tes monorepo, 134 API suite, 66 Web suite, dan build produksi Next.js) telah diverifikasi lulus 100% oleh QA.
2. **Mitigasi / Catatan Operasional Rilis**:
   - Pada saat penanganan tiket bantuan kategori `generate` oleh agen customer support manusia, verifikasi keabsahan ID Job yang disertakan pelanggan dapat dicek melalui panel admin `/admin/jobs/:id` yang memiliki visibilitas lengkap status pengerjaan dan log teknis provider upstream.

---

## Pembaruan Vault yang Diperlukan

- [ ] `docs/knowledge/05-generate-library/Modules-And-Endpoints.md`: Dokumentasikan ketiadaan relasi langsung antara modul pengaduan pelanggan `/app/support` dengan endpoint inferensi `/jobs`.
- [ ] `docs/knowledge/05-generate-library/Capabilities-And-Boundaries.md`: Tegaskan invariant bahwa laporan kendala inferensi di `/app/support` tidak memicu query riwayat job otomatis maupun mutasi status pengerjaan AI.
