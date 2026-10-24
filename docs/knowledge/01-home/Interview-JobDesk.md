---
feature: home
guardian: guardian-home
doc_type: interview
source_commit: cb5f3d9
updated: 2026-10-23
tags: [guardian/home, doc/interview]
---

# Job Desk & Wawancara Domain: Home & Telemetry

Tanggal: 2026-10-23 · Penanggung Jawab: guardian-home

## Ringkasan Job Desk

- Mengelola seluruh halaman etalase publik: landing beranda `/` (`apps/web/app/page.tsx:15-27`), rute `/landing-page` (`apps/web/app/landing-page/page.tsx:15-26`), rute `/pricing` (`apps/web/app/pricing/page.tsx:10-12`), `/privacy` (`apps/web/app/privacy/page.tsx:9-11`), dan `/terms` (`apps/web/app/terms/page.tsx:9-11`).
- Menata konfigurasi global metadata SEO, OpenGraph, robot indexing, dan skrip Google Tag Manager pada aplikasi web (`apps/web/app/layout.tsx:13-60`).
- Mengatur orkestrasi modal interaksi masuk (login), registrasi, dan lupa kata sandi dari tombol CTA landing page tanpa mengekspos payload pada URL (`apps/web/views/landing/landing-view.tsx:81-145`).
- Menyediakan hook controller sentral `useLandingPage` (`apps/web/hooks/use-landing-page.ts:8-98`) untuk mengatur navigasi antar section (`#pricing`, `#fitur`) dan pembukaan modal secara deklaratif sesuai ADR 0013.
- Mengelola antarmuka dan pemuatan log audit administrasi pada rute `/admin/audit` (`apps/web/app/admin/audit/page.tsx:61-83`) dengan paginasi server-side sesuai ADR 0018.
- Menyediakan API backend audit log `GET /api/admin/audit` (`apps/api/src/routes/admin.ts:548-566`) dan aktivitas pengguna `GET /api/admin/users/:id/activities` (`apps/api/src/routes/admin.ts:380-390`).
- Menyediakan layanan audit database `listAuditLogs` (`apps/api/src/admin/service.ts:708-755`) untuk entitas `AuditLog` (`prisma/schema.prisma:316-329`).
- Menyediakan fungsi logging aktivitas non-blocking `recordUserActivity` dan `listUserActivities` (`apps/api/src/activity/service.ts:16-98`) untuk entitas `UserActivityLog` (`prisma/schema.prisma:394-413`).
- Menjalankan aplikasi independen `apps/telemetry` (`apps/telemetry/src/index.ts:17-327`) untuk pengumpulan log sistem, histogram statistik, metrik server Redis, dan antrean BullMQ.
- Menjalankan sinkronisasi background log file `apps/telemetry/src/log-sync.ts:230-432` ke tabel `SystemLog` (`prisma/schema.prisma:368-392`).

---

## Interview

### Q1: Tanggung jawab utama (1 kalimat)
> Apa mandat tunggal dari fitur ini di dalam sistem?

Home & Telemetry bertanggung jawab atas pengalaman kedatangan pengunjung publik (landing, navigasi harga, ketentuan layanan, privasi), pengelolaan metadata SEO, orkestrasi pembukaan modal CTA autentikasi awal, serta seluruh infrastruktur pencatatan aktivitas audit dan observabilitas telemetry sistem.
*Bukti:* `apps/web/app/page.tsx:15-27`

### Q2: Halaman yang dipegang
> Rute halaman apa saja yang secara penuh dimiliki oleh fitur ini?

- `/` — Halaman landing utama studio AI video & photo (`apps/web/app/page.tsx:15-27`).
- `/landing-page` — Rute alternatif landing page publik (`apps/web/app/landing-page/page.tsx:15-26`).
- `/pricing` — Halaman publik daftar paket yang mengarahkan ke section harga beranda (`apps/web/app/pricing/page.tsx:10-12`).
- `/privacy` — Halaman kebijakan privasi dan perlindungan data pengguna (`apps/web/app/privacy/page.tsx:9-11`).
- `/terms` — Halaman syarat dan ketentuan penggunaan layanan studio (`apps/web/app/terms/page.tsx:9-11`).
- `/admin/audit` — Halaman internal admin untuk jejak rekam audit aktivitas sistem (`apps/web/app/admin/audit/page.tsx:61-83`).

### Q3: Hook/controller
> Custom hooks atau controller apa saja di sisi klien yang mengelola logika antarmuka fitur ini?

- `useLandingPage` — Mengatur state pembukaan modal login/register/lupa sandi, pembersihan URL pasca-redirect OAuth error, dan smooth scrolling antar section landing page (`apps/web/hooks/use-landing-page.ts:8-98`).

### Q4: Endpoint milik sendiri
> Endpoint API apa saja yang status kepemilikannya penuh dipegang oleh fitur ini?

| Method | FE Path | BE Path | Handler Backend | Bukti File:Baris |
|---|---|---|---|---|
| `GET` | `/api/admin/audit` | `/admin/audit` | `handleListAudit` | `apps/api/src/routes/admin.ts:548-566` |
| `GET` | `/api/admin/users/:id/activities` | `/admin/users/:id/activities` | `handleGetUserActivities` | `apps/api/src/routes/admin.ts:380-390` |
| `GET` | `/api/health` | `/api/health` | inline health checker | `apps/api/src/index.ts:250` |
| `GET` | `/health` (telemetry) | `/health` | inline status check | `apps/telemetry/src/index.ts:31-33` |
| `GET` | `/api/logs` (telemetry) | `/api/logs` | inline log search & pagination | `apps/telemetry/src/index.ts:122-163` |
| `GET` | `/api/stats` (telemetry) | `/api/stats` | inline timeline histogram & stats | `apps/telemetry/src/index.ts:166-203` |
| `GET` | `/api/logs/:id` (telemetry) | `/api/logs/:id` | inline log detail getter | `apps/telemetry/src/index.ts:206-213` |
| `POST` | `/api/ingest` (telemetry) | `/api/ingest` | inline ingestion handler | `apps/telemetry/src/index.ts:216-258` |
| `GET` | `/api/redis/summary` (telemetry) | `/api/redis/summary` | inline redis & bullmq status | `apps/telemetry/src/index.ts:275-290` |
| `POST` | `/api/logs/sync` (telemetry) | `/api/logs/sync` | `syncLogFiles` | `apps/telemetry/src/index.ts:293-296` |
| `GET` | `/api/logs/sync-status` (telemetry) | `/api/logs/sync-status` | `getLastSyncStatus` | `apps/telemetry/src/index.ts:299-301` |

### Q5: Endpoint guardian lain yang dikonsumsi
> Endpoint milik guardian fitur lain apa saja yang dipanggil atau dibutuhkan oleh halaman/hook fitur ini?

| Method | FE Path | Owner Asli | Dipanggil Dari (File:Baris) | Tujuan Penggunaan |
|---|---|---|---|---|
| `GET` | `/api/catalog/topup` (`/customer/packages`) | order | `apps/web/lib/server-api.ts:166` | Memuat paket koin/sparks publik di landing page SSR (`apps/web/app/page.tsx:24`) |
| `GET` | `/api/user/profile` (`/customer/profile`) | auth | `apps/web/lib/server-api.ts:95` | Deteksi apakah user sudah masuk saat membuka beranda untuk dialihkan ke `/app/generate` (`apps/web/app/page.tsx:18-21`) |
| `GET` | `/api/admin/me` (`/admin/me`) | auth | `apps/web/lib/server-api.ts:85` | Autentikasi sesi admin sebelum memuat halaman audit aktivitas (`apps/web/app/admin/audit/page.tsx:70`) |

### Q6: Model Prisma yang disentuh
> Tabel atau entitas Prisma database apa saja yang dibaca atau dimodifikasi oleh fitur ini?

- `SystemLog` — `prisma/schema.prisma:368-392` (Akses: Read / Write via Telemetry di `apps/telemetry/src/index.ts:144-151` dan `apps/telemetry/src/index.ts:238-255`)
- `UserActivityLog` — `prisma/schema.prisma:394-413` (Akses: Read / Write via `apps/api/src/activity/service.ts:30-44` dan `apps/api/src/activity/service.ts:69-76`)
- `AuditLog` — `prisma/schema.prisma:316-329` (Akses: Read via `apps/api/src/admin/service.ts:731-740`)

### Q7: Invariant/ADR yang dijaga
> Aturan arsitektur fundamental atau keputusan ADR apa saja yang wajib selalu ditegakkan tanpa kompromi?

1. **Pemisahan Controller dan View (ADR 0013)**: Halaman landing dan komponen view tidak boleh memuat state autentikasi internal atau fetch data langsung di JSX, melainkan murni mengonsumsi controller `useLandingPage` — Bukti implementasi: `apps/web/views/landing/landing-view.tsx:27-38` dan `apps/web/hooks/use-landing-page.ts:8-98`.
2. **Kerahasiaan Nama Model & Provider Upstream (AGENTS.md)**: Etalase publik dilarang keras menampilkan nama upstream AI (OpenAI, Flux, GPT, Seedance, Wan, Fal.ai, Siray, dll.) — Bukti implementasi: `AGENTS.md:52-57` dan `apps/web/views/landing/components/landing-models.tsx:1-170`.
3. **Pencatatan Aktivitas Bersifat Non-Blocking**: Error atau keterlambatan pada logger aktivitas pengguna tidak boleh memutus atau menggagalkan transaksi bisnis utama pengguna — Bukti implementasi: `apps/api/src/activity/service.ts:45-48`.
4. **Paginasi & Pengurutan Server-Side (ADR 0018)**: Seluruh daftar audit dan aktivitas wajib dipaginasi di database Postgres menggunakan `take` dan `skip`, dilarang melakukan filtering atau slicing di browser — Bukti implementasi: `apps/api/src/admin/service.ts:723-737` dan `apps/web/app/admin/audit/page.tsx:20-58`.

### Q8: Yang tidak boleh dilakukan
> Batasan keras (*boundaries*) atau anti-pola apa saja yang dilarang dilakukan di dalam domain fitur ini?

- [ ] Melakukan proses validasi kredensial login/registrasi langsung di domain Home; seluruh penanganan sesi dan OTP wajib diserahkan kepada `guardian-auth` — Bukti batasan: `apps/web/hooks/use-landing-page.ts:4-6`.
- [ ] Menampilkan nama vendor atau model upstream mentah di teks antarmuka publik atau landing page — Bukti batasan: `AGENTS.md:52-57`.
- [ ] Melempar exception yang membatalkan operasi pengguna ketika pencatatan `recordUserActivity` gagal — Bukti batasan: `apps/api/src/activity/service.ts:45-48`.
- [ ] Mengambil seluruh data audit log ke memori browser lalu melakukan paginasi di frontend — Bukti batasan: `apps/web/app/admin/audit/page.tsx:20-58`.

### Q9: Kode error yang mungkin keluar
> Kode error spesifik (@ai-gen-free/core atau HTTP error) apa saja yang diproduksi oleh domain fitur ini?

| Kode Error | HTTP Status | Kondisi Pemicu | Bukti File:Baris |
|---|---|---|---|
| `D001` | 400 | Parameter query pada endpoint admin audit atau aktivitas tidak valid (`ADMIN_INVALID_PARAM`) | `packages/core/src/errors.ts:45` |
| `E001` | 503 | Backend sistem belum siap menerima traffic (`NOT_READY`) | `packages/core/src/errors.ts:48` |
| `E002` | 400 | Validasi parameter payload log atau request gagal (`VALIDATION_ERROR`) | `packages/core/src/errors.ts:49` |
| `E003` | 404 | Entri log spesifik tidak ditemukan pada telemetry (`NOT_FOUND`) | `packages/core/src/errors.ts:50` |

### Q10: Event realtime/queue/webhook
> Event asinkron apa saja yang dipancarkan atau ditangani (SSE, Redis/BullMQ queue, atau webhook gateway)?

- **SSE**: Home tidak menyiarkan SSE; konsumsi SSE dikelola oleh modul billing dan generate (`apps/web/lib/api-mapping.ts:77-78`).
- **BullMQ**: Pemantauan metrik antrean BullMQ via Telemetry Redis Service — `apps/telemetry/src/redis-metrics.ts:261-390`.
- **Webhook**: Tidak ada endpoint webhook pada Home; webhook payment gateway dikelola oleh order (`apps/web/lib/api-mapping.ts:196-201`).
- **File Watcher**: Sinkronisasi log berbasis debounced fs watcher di background Telemetry — `apps/telemetry/src/log-sync.ts:377-432`.

### Q11: Insiden/RCA yang pernah terjadi
> Insiden atau kegagalan apa yang pernah terdokumentasi dan apa pelajaran yang dipetik?

- [[../../rca/RCA-2026-10-09-LOGIN-REDIRECT-BOUNCE.md|RCA: Login & OTP Redirect Bounce ke Landing Page]] — Pelajaran: `fetchUserApi()` di `apps/web/lib/server-api.ts` wajib meneruskan header kontekstual (`user-agent`, IP forwarder) dari server component agar user yang telah memiliki sesi aktif tidak mental kembali ke beranda `/`.
- [[../../rca/RCA-2026-10-09-UNAUTHENTICATED-CHECKOUT-LOGIN-LOOP.md|RCA: Unauthenticated Checkout Login Loop]] — Pelajaran: Pemilihan paket harga dari landing page `/pricing` menuju checkout harus menjaga state paket saat modal login muncul sehingga pengguna tidak terperangkap dalam loop login berulang.

### Q12: Titik telusur pertama saat ada laporan "fitur rusak"
> Jika ada tiket keluhan atau laporan error dari user, berkas kode atau log mana yang harus diperiksa pertama kali?

1. **Titik Entri Klien**: `apps/web/views/landing/landing-view.tsx:25-40` dan hook controller `apps/web/hooks/use-landing-page.ts:8-45`.
2. **Titik Entri Backend**: `apps/api/src/routes/admin.ts:548-566` (untuk audit log) atau `apps/telemetry/src/index.ts:122-163` (untuk telemetry log).
3. **Titik Proses / Worker**: `apps/api/src/activity/service.ts:16-49` (pencatatan aktivitas) dan daemon sinkronisasi log `apps/telemetry/src/log-sync.ts:230-295`.
