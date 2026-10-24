---
feature: home
guardian: guardian-home
doc_type: modules
source_commit: cb5f3d9
updated: 2026-10-23
tags: [guardian/home, doc/modules]
---

# Modul & Endpoint: Home & Telemetry

Dokumen ini memetakan seluruh modul, halaman antarmuka, kontroler hook, rute API Fastify/Telemetry, fungsi internal backend, dan model Prisma yang dimiliki maupun dikonsumsi oleh domain Home & Telemetry.

---

## Halaman

Daftar rute halaman Next.js yang menjadi kepemilikan guardian-home:

| Route | Entry File | View Komponen | Owner | Konsumen | Deskripsi |
|---|---|---|---|---|---|
| `/` | `apps/web/app/page.tsx:1-28` | `LandingPageView` (`apps/web/views/landing/landing-view.tsx:1-148`) | home | auth, order | Beranda utama satulabs.id, etalase visual, dan pintu masuk CTA |
| `/landing-page` | `apps/web/app/landing-page/page.tsx:1-27` | `LandingPageView` (`apps/web/views/landing/landing-view.tsx:1-148`) | home | auth, order | Rute alternatif promosi landing page |
| `/pricing` | `apps/web/app/pricing/page.tsx:1-12` | `PricingPage` (redirect ke `/#pricing`) | home | order | Rute SEO untuk daftar harga yang mengarahkan ke section landing |
| `/privacy` | `apps/web/app/privacy/page.tsx:1-11` | `PrivacyPageView` (`apps/web/views/privacy/privacy-view.tsx:1-173`) | home | - | Dokumen kebijakan privasi dan perlindungan data pengguna |
| `/terms` | `apps/web/app/terms/page.tsx:1-11` | `TermsPageView` (`apps/web/views/terms/terms-view.tsx:1-266`) | home | - | Dokumen syarat dan ketentuan layanan studio AI |
| `/admin/audit` | `apps/web/app/admin/audit/page.tsx:1-84` | `AdminAuditPageView` (`apps/web/views/admin/audit/admin-audit-view.tsx:1-34`) | home | - | Panel admin jejak audit aktivitas sistem dengan paginasi server-side |

Komponen pendukung terkait:
- `RootLayout` & metadata SEO: `apps/web/app/layout.tsx:13-60`
- `LandingHero`: `apps/web/views/landing/components/landing-hero.tsx:1-120`
- `LandingModels`: `apps/web/views/landing/components/landing-models.tsx:1-170`
- `LandingPricing`: `apps/web/views/landing/components/landing-pricing.tsx:1-74`
- `AdminAuditList`: `apps/web/views/admin/audit/components/audit-list.tsx:1-212`

---

## Hook & Controller

Controller logika di sisi klien sesuai ketentuan ADR 0013:

- `useLandingPage` (`apps/web/hooks/use-landing-page.ts:8-98`):
  - Mengorkestrasikan hook anak `useLogin` (`apps/web/hooks/use-login.ts:31-70`), `useRegister` (`apps/web/hooks/use-register.ts:16-50`), dan `useForgotPassword` (`apps/web/hooks/use-forgot-password.ts:14-45`).
  - Menyediakan fungsi navigasi smooth scroll `scrollToSection` (`apps/web/hooks/use-landing-page.ts:13-18`).
  - Membersihkan parameter URL OAuth error pasca-redirect (`apps/web/hooks/use-landing-page.ts:24-35`).
  - Menghandle pembukaan dan perpindahan antar modal auth (`apps/web/hooks/use-landing-page.ts:46-85`).

---

## Endpoint (owner)

Endpoint API yang dimiliki secara penuh oleh domain Home & Telemetry:

### 1. API Core Backend (`apps/api`)

| Method | FE Path | BE Path | Handler Backend | Bukti File:Baris |
|---|---|---|---|---|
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

---

## BE-only

Fungsi internal backend dan service domain tanpa ekspos rute HTTP langsung ke publik:

- `recordUserActivity` (`apps/api/src/activity/service.ts:16-49`): Logging non-blocking aktivitas pengguna ke tabel `UserActivityLog`.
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

---

## Data (Prisma model)

Model database pada `prisma/schema.prisma` yang dikelola atau dibaca oleh domain Home & Telemetry:

- `SystemLog` (`prisma/schema.prisma:368-392`):
  - Model penyimpanan log terpusat sistem (level, service, event, message, transactionId, userId, jobId, durationMs, httpStatus, error, context).
  - Digunakan oleh microservice Telemetry (`apps/telemetry/src/index.ts:144-151`).
- `UserActivityLog` (`prisma/schema.prisma:394-413`):
  - Model jejak aksi pengguna (userId, action, ip, provider/ISP, os, browser, deviceType, country, city, region, metadata).
  - Dikelola oleh `apps/api/src/activity/service.ts:30-44`.
- `AuditLog` (`prisma/schema.prisma:316-329`):
  - Model rekaman audit tindakan administratif (actorId, action, target, ip, meta, createdAt).
  - Dibaca oleh `apps/api/src/admin/service.ts:731-740` untuk rute `/admin/audit`.
