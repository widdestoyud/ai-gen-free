---
feature: home
guardian: guardian-home
doc_type: boundaries
source_commit: cb5f3d9
updated: 2026-10-23
tags: [guardian/home, doc/boundaries]
---

# Kapabilitas & Batasan: Home & Telemetry

Dokumen ini mendefinisikan batasan wewenang (*capabilities & boundaries*), invariant arsitektur wajib, keputusan ADR, serta penanganan kode error untuk domain Home & Telemetry.

---

## Bisa Dilakukan

Hal-hal yang secara sah menjadi kapabilitas domain Home & Telemetry:

1. **Penyajian Etalase Publik**:
   - Menampilkan beranda `/` (`apps/web/app/page.tsx:15-27`) dan `/landing-page` (`apps/web/app/landing-page/page.tsx:15-26`) yang memuat Hero section sinematik, galeri inspirasi, rincian fitur bento grid, jaminan privasi, 3 langkah alur, dan FAQ.
   - Menyajikan rute kebijakan privasi `/privacy` (`apps/web/app/privacy/page.tsx:9-11`) dan syarat ketentuan `/terms` (`apps/web/app/terms/page.tsx:9-11`).
2. **Pengelolaan Metadata SEO & Pelacakan**:
   - Menetapkan metadata title template, openGraph, robots indexing policy, author, dan keywords pada `apps/web/app/layout.tsx:13-43`.
   - Menginjeksi tag manager pihak ketiga (Google Tag Manager & GA) secara deklaratif melalui komponen script di `apps/web/app/layout.tsx:50-60`.
3. **Orkestrasi CTA & Modal Autentikasi**:
   - Mengontrol transisi antar modal masuk, registrasi, lupa password, dan OTP secara deklaratif tanpa mengubah path URL (`apps/web/hooks/use-landing-page.ts:46-85`).
   - Membersihkan query parameter error OAuth pasca-redirect eksternal (`apps/web/hooks/use-landing-page.ts:24-35`).
4. **Navigasi Harga & Handoff Pesanan**:
   - Menampilkan paket harga koin yang dimuat secara SSR dari backend (`apps/web/views/landing/components/landing-pricing.tsx:15-74`).
   - Melakukan handoff pengunjung ke checkout pesanan `/checkout?packageId=...` yang dimiliki oleh `guardian-order` (`apps/web/views/landing/landing-view.tsx:70-72`).
5. **Observabilitas & Audit Aktivitas**:
   - Menyediakan panel admin audit log jejak perubahan di `/admin/audit` (`apps/web/app/admin/audit/page.tsx:61-83`).
   - Mencatat setiap interaksi sistem oleh pengguna ke dalam `UserActivityLog` secara asinkron tanpa memblokir request transaksi (`apps/api/src/activity/service.ts:16-49`).
   - Mengoperasikan microservice observabilitas telemetry terpisah di port 5050 untuk memantau metrik Redis, antrean BullMQ, dan histori log sistem (`apps/telemetry/src/index.ts:17-327`).

---

## Tidak Boleh Dilakukan

Batasan ketat (*hard boundaries*) yang dilarang dilanggar oleh domain Home:

1. **Dilarang Mengekspos Nama Provider / Model Upstream di Publik**:
   - Komponen landing page, showcase model, teks promo, dan respons API publik dilarang keras memuat nama vendor upstream seperti OpenAI, Bytedance, Alibaba, Flux, GPT, Seedance, Wan, Qwen, Fal.ai, atau Siray (`AGENTS.md:52-57`).
   - Seluruh nama model wajib diabstraksikan menjadi identitas kanonik (`t2i-standard`, `t2i-spicy`, `video-standard`, `video-spicy`).
2. **Dilarang Menangani Logika Kredensial & Autentikasi Langsung**:
   - Domain Home tidak boleh memproses verifikasi password, pembuatan session, atau enkripsi token sendiri; tugas ini wajib diserahkan kepada `guardian-auth` (`apps/web/hooks/use-landing-page.ts:4-6`).
3. **Dilarang Memproses Checkout / Transaksi Keuangan**:
   - Domain Home tidak boleh membuat invoice, memproses pembayaran gateway, atau memotong kuota sparks; alur diarahkan ke `/checkout` milik `guardian-order` (`apps/web/views/landing/landing-view.tsx:70-72`).
4. **Dilarang Membiarkan Kegagalan Logging Menggagalkan Transaksi Bisnis**:
   - Fungsi `recordUserActivity` wajib berjalan non-blocking dan membungkus eksekusi dalam blok try-catch yang aman agar anomali pada tabel log tidak mematikan fitur login, pemesanan, atau generate (`apps/api/src/activity/service.ts:45-48`).
5. **Dilarang Melakukan Paginasi atau Penyaringan Client-Side**:
   - Halaman `/admin/audit` dan rute aktivitas dilarang mengambil semua baris data lalu melakukan slicing array di memori browser; seluruh limit, offset, filter aksi, dan sorting wajib dijalankan di level database Postgres (`apps/web/app/admin/audit/page.tsx:20-58` dan `AGENTS.md:57`).
6. **Dilarang Mengirim State Aksi Autentikasi via Query String URL**:
   - Sesuai ADR 0016, parameter sensitif atau state aksi modal tidak boleh ditempelkan pada URL query string (`docs/adr/0016-json-body-payload-only.md:15-27`).

---

## Invariant & ADR

Keputusan arsitektur dan invariant yang wajib dipertahankan:

1. **ADR 0013: Separation of Concerns (Hooks sebagai Controller)**:
   - File `apps/web/views/landing/` hanya boleh berupa Mantine View yang menerima props atau controller hooks (`apps/web/views/landing/landing-view.tsx:25-40`).
   - Logika state, scroll, dan modal wajib terisolasi di `apps/web/hooks/use-landing-page.ts:8-98`.
2. **ADR 0018: Paginasi, Pengurutan, & Penyaringan Server-Side**:
   - Paginasi pada `apps/api/src/admin/service.ts:723-737` memanfaatkan composite indexing PostgreSQL (`prisma/schema.prisma:326-328`).
   - Halaman `apps/web/app/admin/audit/page.tsx:20-58` meneruskan parameter `page`, `limit`, `action`, `sortBy`, dan `sortOrder` langsung ke API backend.
3. **ADR 0017: Struktur Direktori Web & Pemetaan Kontrak API**:
   - Entry point diisolasi ke `apps/web/app/` sedangkan tampilan ke `apps/web/views/` (`AGENTS.md:52-55`).
   - Seluruh endpoint Fastify backend yang dipanggil oleh Home terdaftar di `apps/web/lib/api-mapping.ts:400-530`.
4. **Non-Blocking Observabilitas & Resilience**:
   - Logger aktivitas pengguna dirancang fire-and-forget dengan penanganan error internal (`apps/api/src/activity/service.ts:45-48`).
   - Telemetry watcher menggunakan mekanisme debounced sync untuk mencegah starvation I/O pada server log (`apps/telemetry/src/log-sync.ts:363-375`).

---

## Kode Error

Kode error terstandarisasi yang diproduksi atau ditangani oleh domain Home & Telemetry:

| Kode Error | HTTP Status | Nama Error | Kondisi Pemicu & Penanganan | Bukti File:Baris |
|---|---|---|---|---|
| `D001` | 400 | `ADMIN_INVALID_PARAM` | Terjadi saat parameter query audit log (`page`, `limit`, `sortBy`, `sortOrder`) tidak sesuai tipe data | `packages/core/src/errors.ts:45` |
| `E001` | 503 | `NOT_READY` | Layanan backend belum siap melayani traffic atau koneksi database terputus | `packages/core/src/errors.ts:48` |
| `E002` | 400 | `VALIDATION_ERROR` | Terjadi ketika payload endpoint ingest log (`/api/ingest`) tidak menyertakan field wajib `message` atau `event` | `packages/core/src/errors.ts:49` |
| `E003` | 404 | `NOT_FOUND` | Terjadi saat pemanggilan log sistem spesifik via `GET /api/logs/:id` tidak menemukan id yang dicari | `packages/core/src/errors.ts:50` |
| `E004` | 429 | `SYSTEM_RATE_LIMITED` | Batas kecepatan request sistem terlampaui pada endpoint observabilitas | `packages/core/src/errors.ts:51` |
