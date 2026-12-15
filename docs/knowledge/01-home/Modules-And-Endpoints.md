---
feature: home
guardian: guardian-home
doc_type: modules
source_commit: eae82a6
updated: 2026-10-30
tags: [guardian/home, doc/modules]
---

# Modul & Endpoint: Home & Telemetry

Dokumen ini memetakan seluruh modul, halaman antarmuka, kontroler hook, rute API Fastify/Telemetry, fungsi internal backend, dan model Prisma yang dimiliki maupun dikonsumsi oleh domain Home & Telemetry.

---

## Halaman

Daftar rute halaman Next.js yang menjadi kepemilikan guardian-home:

| Route | Entry File | View Komponen | Owner | Konsumen | Deskripsi |
|---|---|---|---|---|---|
| `/` | `apps/web/app/page.tsx:1-124` | `LandingPageView` (`apps/web/views/landing/landing-view.tsx:1-178`) | home | auth, order | Beranda utama satulabs.id, etalase visual, dan pintu masuk CTA |
| `/landing-page` | `apps/web/app/landing-page/page.tsx:1-123` | `LandingPageView` (`apps/web/views/landing/landing-view.tsx:1-178`) | home | auth, order | Rute alternatif promosi landing page |
| `/pricing` | `apps/web/app/pricing/page.tsx:1-12` | `PricingPage` (redirect ke `/#pricing`) | home | order | Rute SEO untuk daftar harga yang mengarahkan ke section landing |
| `/privacy` | `apps/web/app/privacy/page.tsx:1-11` | `PrivacyPageView` (`apps/web/views/privacy/privacy-view.tsx:1-164`) | home | - | Dokumen kebijakan privasi dan perlindungan data pengguna |
| `/terms` | `apps/web/app/terms/page.tsx:1-11` | `TermsPageView` (`apps/web/views/terms/terms-view.tsx:1-187`) | home | - | Dokumen syarat dan ketentuan layanan studio AI |
| `/admin/audit` | `apps/web/app/admin/audit/page.tsx:1-84` | `AdminAuditPageView` (`apps/web/views/admin/audit/admin-audit-view.tsx:1-34`) | home | - | Panel admin jejak audit aktivitas sistem dengan paginasi server-side |
| `/admin/showcase` | `apps/web/app/admin/showcase/page.tsx:1-12` | `AdminShowcaseView` (`apps/web/views/admin/showcase/admin-showcase-view.tsx:1-210`) | home | - | Panel administrasi kurasi etalase karya showcase galeri beranda |
| `/admin/legal` | `apps/web/app/admin/legal/page.tsx:1-12` | `AdminLegalView` (`apps/web/views/admin/legal/admin-legal-view.tsx:1-265`) | home | - | Panel administrasi pengelolaan klausul dokumen legal dan broadcast email |

Komponen pendukung terkait:
- `RootLayout` & metadata SEO: `apps/web/app/layout.tsx:13-60`
- `LandingHero`: `apps/web/views/landing/components/landing-hero.tsx:1-259`
- `LandingModels`: `apps/web/views/landing/components/landing-models.tsx:1-271`
- `LandingPricing`: `apps/web/views/landing/components/landing-pricing.tsx:1-74`
- `ShowcaseInspectorModal`: `apps/web/views/landing/components/showcase-inspector-modal.tsx:1-198`
- `AdminShowcaseTable`: `apps/web/views/admin/showcase/components/showcase-table.tsx:1-209`
- `AdminShowcaseFormModal`: `apps/web/views/admin/showcase/components/showcase-form-modal.tsx:1-268`
- `AdminLegalView`: `apps/web/views/admin/legal/admin-legal-view.tsx:1-265`
- `UploadPolicyModal`: `apps/web/components/upload-policy-modal.tsx:1-143`
- `AdminAuditList`: `apps/web/views/admin/audit/components/audit-list.tsx:1-212`

---

## Hook & Controller

Controller logika di sisi klien sesuai ketentuan ADR 0013:

- `useLandingPage` (`apps/web/hooks/use-landing-page.ts:8-134`):
  - Mengorkestrasikan hook anak `useLogin` (`apps/web/hooks/use-login.ts:31-70`), `useRegister` (`apps/web/hooks/use-register.ts:16-50`), `useForgotPassword` (`apps/web/hooks/use-forgot-password.ts:14-45`), dan `useShowcase` (`apps/web/hooks/use-showcase.ts:30-80`).
  - Menyediakan fungsi navigasi smooth scroll `scrollToSection` (`apps/web/hooks/use-landing-page.ts:13-18`).
  - Membersihkan parameter URL OAuth error pasca-redirect (`apps/web/hooks/use-landing-page.ts:24-35`).
  - Menghandle pembukaan dan perpindahan antar modal auth (`apps/web/hooks/use-landing-page.ts:46-85`).
  - Menyediakan callback `handleTryPromptInStudio` (`apps/web/hooks/use-landing-page.ts:93-118`): menyimpan payload karya showcase `{ prompt, modelId, mediaType, aspectRatio, ts }` ke `sessionStorage` dengan kunci `satulabs:pending_remix` (TTL 30 menit), menutup inspector modal, dan membuka `LoginModal` jika belum terautentikasi atau mengarahkan ke `/app/generate` jika sudah login.
- `useShowcase` (`apps/web/hooks/use-showcase.ts:1-221`):
  - Mengambil daftar etalase galeri kurasi dari `GET /api/catalog/showcase` dengan filter jenis media (`all`, `image`, `video`) dan paginasi 8 kartu awal dengan tombol "Muat Lebih Banyak".
  - Mengatur state pratinjau `inspectorItem` untuk membuka dan menutup `ShowcaseInspectorModal`.
- `useAdminShowcase` (`apps/web/hooks/use-admin-showcase.ts:1-281`):
  - Controller administrasi kurasi etalase galeri: daftar item paginasi, filter status `isActive`, pencarian judul/prompt, modal tambah/edit item, reorder urutan `sortOrder`, dan hapus item via rute `/api/admin/showcase` & `/api/admin/showcase/:id`.
- `useAdminLegal` (`apps/web/hooks/use-admin-legal.ts:1-93`):
  - Controller administrasi klausul dokumen legal: memuat daftar dokumen dari `/api/admin/legal`, menyimpan revisi klausul `terms`, `privacy`, dan `upload-policy` ke `PUT /api/admin/legal/:slug`, serta memicu pengiriman notifikasi broadcast email ke pelanggan aktif via worker BullMQ `legal-notify`.

---

## Endpoint (owner)

Endpoint API yang dimiliki secara penuh oleh domain Home & Telemetry:

### 1. API Core Backend (`apps/api`)

| Method | FE Path | BE Path | Handler Backend | Bukti File:Baris |
|---|---|---|---|---|
| `GET` | `/api/catalog/showcase` | `/catalog/showcase` | `listPublicShowcase` | `apps/api/src/routes/showcase.ts:30-40` |
| `GET` | `/api/catalog/showcase/:id/media` | `/catalog/showcase/:id/media` | `handleGetShowcaseMedia` | `apps/api/src/routes/showcase.ts:68-114` |
| `GET` | `/api/catalog/legal/:slug` | `/catalog/legal/:slug` | `handleGetPublicLegal` | `apps/api/src/routes/legal.ts:30-53` |
| `GET` | `/api/admin/showcase` | `/admin/showcase` | `handleListAdminShowcase` | `apps/api/src/routes/showcase.ts:116-144` |
| `POST` | `/api/admin/showcase` | `/admin/showcase` | `handleCreateAdminShowcase` | `apps/api/src/routes/showcase.ts:146-210` |
| `PATCH` | `/api/admin/showcase/:id` | `/admin/showcase/:id` | `handleUpdateAdminShowcase` | `apps/api/src/routes/showcase.ts:212-236` |
| `DELETE` | `/api/admin/showcase/:id` | `/admin/showcase/:id` | `handleDeleteAdminShowcase` | `apps/api/src/routes/showcase.ts:238-246` |
| `GET` | `/api/admin/legal` | `/admin/legal` | `handleListAdminLegal` | `apps/api/src/routes/legal.ts:55-71` |
| `PUT` | `/api/admin/legal/:slug` | `/admin/legal/:slug` | `handleUpdateAdminLegal` | `apps/api/src/routes/legal.ts:73-164` |
| `GET` | `/api/admin/audit` | `/admin/audit` | `handleListAudit` | `apps/api/src/routes/admin.ts:548-566` |
| `GET` | `/api/admin/users/:id/activities` | `/admin/users/:id/activities` | `handleGetUserActivities` | `apps/api/src/routes/admin.ts:380-390` |
| `GET` | `/api/health` | `/api/health` | inline handler | `apps/api/src/index.ts:250` |

### 2. Microservice Telemetry (`apps/telemetry`)

| Method | Endpoint | Deskripsi | Bukti File:Baris |
|---|---|---|---|
| `GET` | `/health` | Health check service telemetry | `apps/telemetry/src/index.ts:31-33` |
| `GET` | `/api/logs` | Pencarian & paginasi data system log | `apps/telemetry/src/index.ts:122-163` |
| `GET` | `/api/stats` | Histogram metrik harian & agregasi error | `apps/telemetry/src/index.ts:166-203` |
| `GET` | `/api/logs/:id` | Mengambil detail 1 baris log sistem | `apps/telemetry/src/index.ts:206-213` |
| `POST` | `/api/ingest` | Ingest log entri baru dari service eksternal | `apps/telemetry/src/index.ts:216-258` |
| `GET` | `/api/redis/info` | Metrik server Redis & penggunaan memori | `apps/telemetry/src/index.ts:261-263` |
| `GET` | `/api/redis/queues` | Status antrean BullMQ (waiting, active, failed) | `apps/telemetry/src/index.ts:265-267` |
| `GET` | `/api/redis/keys` | Ringkasan keyspace Redis & sampel key | `apps/telemetry/src/index.ts:270-272` |
| `GET` | `/api/redis/summary` | Konsolidasi metrik Redis, BullMQ, & circuit breaker | `apps/telemetry/src/index.ts:275-290` |
| `POST` | `/api/logs/sync` | Sinkronisasi manual file log ke database | `apps/telemetry/src/index.ts:293-296` |
| `GET` | `/api/logs/sync-status` | Status terakhir dari proses sinkronisasi log | `apps/telemetry/src/index.ts:299-301` |
| `GET` | `/api/circuit-breaker` | Status sirkuit breaker provider Siray | `apps/telemetry/src/index.ts:304-306` |
| `POST` | `/api/circuit-breaker/reset` | Reset manual circuit breaker ke kondisi tertutup | `apps/telemetry/src/index.ts:309-311` |

---

## Endpoint yang Dikonsumsi (owner lain)

Endpoint milik guardian fitur lain yang dipanggil oleh halaman/komponen Home:

| Method | FE Path | BE Path | Owner Asli | Dipanggil Dari | Alasan Konsumsi |
|---|---|---|---|---|---|
| `GET` | `/api/catalog/topup` | `/customer/packages` | order | `apps/web/lib/server-api.ts:166` | Pemuatan data paket koin pada server component beranda `apps/web/app/page.tsx:24` |
| `GET` | `/api/user/profile` | `/customer/profile` | auth | `apps/web/lib/server-api.ts:95` | Pengecekan sesi pengguna aktif di server component beranda `apps/web/app/page.tsx:18` |
| `GET` | `/api/admin/me` | `/admin/me` | auth | `apps/web/lib/server-api.ts:85` | Validasi sesi admin sebelum memuat audit log di `apps/web/app/admin/audit/page.tsx:70` |
| `POST` | `/api/admin/jobs/:id/promote-showcase` | `/admin/jobs/:id/promote-showcase` | generate | `apps/web/views/admin/jobs/components/jobs-list.tsx:122` | Promosi hasil render job berhasil ke etalase showcase galeri beranda |

---

## BE-only

Fungsi internal backend dan service domain tanpa ekspos rute HTTP langsung ke publik:

- `listPublicShowcase` (`apps/api/src/showcase/service.ts:29-88`): Kueri publik etalase showcase aktif dengan filter tipe dan batasan paginasi cursor.
- `listAdminShowcase` (`apps/api/src/showcase/service.ts:90-155`): Kueri kurasi admin showcase dengan filter tipe, status aktif, pencarian teks, dan paginasi.
- `createAdminShowcase` (`apps/api/src/showcase/service.ts:157-236`): Pembuatan entri showcase baru oleh admin dengan sanitasi anti-vendor leak.
- `updateAdminShowcase` (`apps/api/src/showcase/service.ts:238-294`): Pembaruan metadata item showcase oleh admin.
- `deleteAdminShowcase` (`apps/api/src/showcase/service.ts:296-332`): Penghapusan item showcase oleh admin.
- `processLegalBroadcastJob` (`apps/worker/src/legal-notify.ts:12-132`): Worker BullMQ pengirim notifikasi broadcast pembaruan klausul legal kepada pelanggan aktif terverifikasi secara ber-batch dan throttling.
- `createLegalMailer` (`apps/worker/src/legal-mailer.ts:42-142`): Adapter pengiriman email broadcast klausul legal dengan dukungan DKIM signing, MIME multipart/alternative, header RFC 8058 One-Click Unsubscribe, dan RFC 5322 Message-ID format.
- `resolveDkimConfig` (`apps/worker/src/legal-mailer.ts:17-30`): Resolusi konfigurasi DKIM (domain, selector, private key) untuk penandatanganan email legal.
- `recordUserActivity` (`apps/api/src/activity/service.ts:16-49`): Logging non-blocking aktivitas pengguna ke tabel `UserActivityLog` (termasuk aksi `SUPPORT_REQUEST_SENT` dari rute pengaduan bantuan `/app/support`).
- `listUserActivities` (`apps/api/src/activity/service.ts:51-98`): Query daftar aktivitas pengguna spesifik dengan paginasi dan filter aksi.
- `listAuditLogs` (`apps/api/src/admin/service.ts:708-755`): Query daftar catatan audit perubahan data untuk admin.
- `startLogWatcher` (`apps/telemetry/src/log-sync.ts:377-432`): Background watcher direktori log dengan mekanisme debounce.
- `syncLogFiles` (`apps/telemetry/src/log-sync.ts:230-295`): Parser dan sinkronisasi file log fisik ke entitas `SystemLog`.
- `fetchRedisServerMetrics` (`apps/telemetry/src/redis-metrics.ts:144-259`): Pengecekan kesehatan server dan alokasi memori Redis.
- `fetchBullQueuesMetrics` (`apps/telemetry/src/redis-metrics.ts:261-390`): Inspeksi beban antrean job generate BullMQ.
- `fetchRedisKeyspaceSummary` (`apps/telemetry/src/redis-metrics.ts:392-476`): Analisis distribusi key pada Redis.

---

## Modul Backend/Worker/Package

1. **`apps/telemetry`**: Microservice mandiri Fastify yang bertugas sebagai pusat observabilitas, pemantauan status Redis & antrean BullMQ, serta ingest dan query log sistem.
2. **`apps/api/src/activity`**: Modul layanan di core backend untuk mencatat setiap interaksi penting pengguna tanpa mengganggu responsivitas endpoint transaksi utama.
3. **`apps/api/src/admin`**: Modul administrasi backend yang mengelola relasi actor dan catatan audit pada tabel `AuditLog`.
4. **`apps/api/src/showcase`**: Modul layanan etalase kurasi galeri beranda, sanitasi anti-vendor upstream (`anti-vendor.ts`), dan konversi thumbnail biner.
5. **`apps/worker/src/legal-notify.ts`**: Worker BullMQ independen (`legal-notify`) untuk broadcast email klausul legal tanpa mengganggu kuota OTP atau antrean inferensi AI.
6. **`apps/worker/src/legal-mailer.ts`** (`apps/worker/src/legal-mailer.ts:1-143`): Modul transporter pengiriman email notifikasi pembaruan hukum resmi dengan kepatuhan RFC 8058 (`List-Unsubscribe`), RFC 5322 (`messageId` kanonik & `replyTo`), multipart/alternative (`text` + `html`), serta penandatanganan DKIM.

---

## Data (Prisma model)

Model database pada `prisma/schema.prisma` yang dikelola atau dibaca oleh domain Home & Telemetry:

- `ShowcaseItem` (`prisma/schema.prisma:450-480`):
  - Model entitas etalase galeri publik beranda (id, title, author, mediaType, modelId, prompt, aspectRatio, width, height, blurhash, thumbnailUrl, thumbnailBytes, previewVideoUrl, previewBytes, estimatedSparks, sortOrder, isActive, sourceJobId, createdByAdminId).
  - Dikelola oleh `apps/api/src/showcase/service.ts:29-332`.
- `LegalDocument` (`prisma/schema.prisma:482-495`):
  - Model penyimpanan dokumen legal dinamis berslug (`terms`, `privacy`, `upload-policy`), title, contentId, contentEn, version, changeSummary, publishedAt, updatedByAdminId.
  - Dikelola oleh `apps/api/src/routes/legal.ts:30-164`.
- `LegalBroadcastJob` (`prisma/schema.prisma:497-517`):
  - Model pelacak status dan progres pekerjaan broadcast massal pembaruan dokumen legal (status, totalRecipients, sentCount, failedCount, lastCursorUserId, errorMessage).
  - Dikelola oleh worker BullMQ `apps/worker/src/legal-notify.ts:12-132`.
- `SystemLog` (`prisma/schema.prisma:368-392`):
  - Model penyimpanan log terpusat sistem (level, service, event, message, transactionId, userId, jobId, durationMs, httpStatus, error, context).
  - Digunakan oleh microservice Telemetry (`apps/telemetry/src/index.ts:144-151`).
- `UserActivityLog` (`prisma/schema.prisma:394-413`):
  - Model jejak aksi pengguna (userId, action, ip, provider/ISP, os, browser, deviceType, country, city, region, metadata).
  - Dikelola oleh `apps/api/src/activity/service.ts:30-44`. Mencatat aksi pengiriman bantuan pelanggan `SUPPORT_REQUEST_SENT` (`apps/api/src/auth/service.ts:1984-1992`) yang dirender pada `UserActivityTable` (`apps/web/views/admin/users/components/user-activity-table.tsx:30-34`) dengan label `"Kirim Tiket Bantuan"` (`apps/web/lib/admin.ts:95-96`) dan badge warna `"cyan"`.
- `AuditLog` (`prisma/schema.prisma:316-329`):
  - Model rekaman audit tindakan administratif (actorId, action, target, ip, meta, createdAt).
  - Dibaca oleh `apps/api/src/admin/service.ts:731-740` untuk rute `/admin/audit`.
