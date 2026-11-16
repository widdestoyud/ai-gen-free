---
feature: generate
guardian: guardian-generate
doc_type: capabilities
source_commit: 017a00d
updated: 2026-11-07
tags: [guardian/generate, doc/capabilities]
---

# Kapabilitas & Batasan: Studio AI, Eksekusi Job & Media Library (Generate)

Dokumen ini mendefinisikan apa yang secara sah dapat dieksekusi (*capabilities*), batasan mutlak yang dilarang (*boundaries*), kumpulan invariant arsitektur dan keputusan ADR, serta standar kode error yang dikelola oleh domain Studio AI, Eksekusi Job & Media Library (`guardian-generate`).

---

## Bisa Dilakukan

Domain `guardian-generate` memiliki kewenangan penuh untuk:

1. **Penerimaan Pekerjaan AI Asinkron (HTTP 202)**: Menerima pembuatan tugas inferensi visual (Text-to-Image, Image-to-Image, Text-to-Video, Image-to-Video, Inpainting, dan 4x Upscale), menahan poin komputasi pengguna melalui transaksi database serial, memasukkan pekerjaan ke antrean BullMQ, dan segera mengembalikan respons HTTP 202 `Accepted` dengan identitas `job_id` serta estimasi nomor antrean (`apps/api/src/routes/jobs.ts:320-365`, `apps/api/src/jobs/service.ts:13-162`).
2. **Penegakan Batas 1 Job Aktif per Pengguna (HTTP 409)**: Memeriksa dan menolak submit pekerjaan baru jika pengguna masih memiliki pekerjaan berstatus `queued` atau `running` di sistem (`apps/api/src/jobs/service.ts:67-72`).
3. **Pengelolaan Katalog Model Abstrak Kanonik**: Menerjemahkan dan mengekspos identifier model kanonik publik (`t2i-standard`, `t2i-spicy`, `video-standard`, `video-spicy`, `image-upscale`, `image-inpaint`) pada endpoint browser (`GET /customer/models`) tanpa mengekspos nama teknis vendor upstream (`apps/api/src/jobs/catalog.ts:111-132`, `apps/api/src/jobs/catalog.ts:220-265`).
4. **Siaran Progres Realtime Server-Sent Events (SSE)**: Menyiarkan transisi progres inferensi (0–100%) dan pengiriman metadata output biner langsung ke peramban klien tanpa polling, didukung denyut jantung ping berkala 15 detik (`apps/api/src/routes/jobs.ts:533-648`).
5. **Orkestrasi Jeda Peredam Antargenerasi (Cooldown Lifecycle)**: Menerapkan masa jeda tunggu (*cooldown*) setelah inferensi dinyatakan berhasil (`succeeded`), membaca durasi dinamis dari `AppSetting` (`generate_cooldown_seconds`), serta menjamin bahwa pekerjaan yang gagal (`failed`) **bebas dari cooldown** (`apps/worker/src/process-job.ts:393-396`, `apps/worker/src/store.ts:142-146`).
6. **Penegakan Kamus Aspek Rasio Kanonik & Resolusi Aman Upstream**: Memetakan rasio aspek pilihan pengguna (`2:3`, `3:2`, `1:1`, `9:16`, `16:9`) ke dimensi target model provider tanpa pernah melakukan fallback ke 1:1 saat orientasi non-square dipilih (`apps/web/lib/aspect-ratio.ts:13-83`, `apps/worker/src/aspect-ratio.ts:1-48`, `AGENTS.md:105`). Khusus rumpun model ByteDance Seedream 5.0 Pro (`t2i-spicy` `bytedance/seedream-5.0-pro-t2i-spicy` dan `i2i-spicy` `bytedance/seedream-5.0-pro-i2i-spicy`), penegakan resolusi aman ambang batas minimum ($\ge 921.600$ piksel) dijamin via `resolveSeedreamSize` (`packages/providers-siray/src/siray.ts:225-299, 463`) yang memetakan `9:16` $\to$ `800x1424` ($1.139.200\text{ px}$) dan `16:9` $\to$ `1424x800` ($1.139.200\text{ px}$), serta mendukung tier 2K (`1584x2816` / `2816x1584`) dan validasi whitelist enum `SEEDREAM_ALLOWED_SIZES`. Model `bytedance/seedream-5.0-pro-i2i-spicy` secara eksklusif hanya dapat dikonfigurasikan pada mode `i2i` dengan `isSpicy: true` dan wajib menyertakan input gambar referensi.
7. **Penerimaan Unggahan Gambar Referensi & Soft Delete**: Menerima stream multipart gambar referensi hingga 5 MB, mengompresi bita ke format WebP berkualitas 82% secara otomatis, menyimpan aset privat, dan mendukung soft delete berkas (`apps/api/src/routes/uploads.ts:132-253`, `apps/api/src/uploads/service.ts:100-487`, `packages/core/src/config/upload.config.ts:6-36`).
8. **Penyajian Galeri Media Terpadu (Unified Library)**: Menampilkan gabungan hasil inferensi AI yang berhasil dan berkas unggahan pengguna dengan paginasi server-side (default 20 item/halaman) sesuai standar ADR 0018 (`apps/api/src/jobs/service.ts:258-450`, `apps/web/hooks/use-library.ts:80-120`).
9. **Manajemen Fitur Bantuan AI (Magic Prompt & Chat)**: Meningkatkan mutu prompt teks visual melalui engine Kelontong dan memfasilitasi percakapan teks asisten AI dengan riwayat sesi percakapan (`apps/api/src/chat/magic-prompt.ts:25-73`, `apps/api/src/chat/chat-service.ts:27-120`).
10. **Pengelolaan Operasional Admin Model & Antrean Tugas**: Mengonfigurasi penetapan model default, mengubah status aktivasi model AI, memantau riwayat seluruh tugas inferensi sistem, mengunduh berkas tugas admin, dan mereset cooldown pengguna (`apps/api/src/routes/admin.ts:267-687`, `apps/web/views/admin/models/components/model-catalog-table.tsx:1-250`).
11. **Promosi Karya Inferensi Berhasil ke Showcase Etalase Publik**: Mendukung aksi promosi dari antrean `/admin/jobs` (`POST /admin/jobs/:id/promote-showcase`) via `apps/api/src/routes/showcase.ts:248-268` & `apps/api/src/showcase/service.ts:334-450`. Aksi dibatasi hanya untuk job berstatus `succeeded`, non-spicy (`isSpicy = false`), dan belum di-purge (`purgedAt = null`). Mengonversi aset output ke thumbnail AVIF ≤ 22 KB + BlurHash, memetakan model ke nama kanonik publik, dan membersihkan kebocoran identitas vendor hulu via `assertNoUpstreamVendorLeak` (`apps/api/src/showcase/anti-vendor.ts:20-42`).
12. **Penerimaan Payload Auto-Fill Studio (`satulabs:pending_remix`)**: Menerima dan mengisi konfigurasi formulir (`prompt`, `mediaType`, `aspectRatio`, `modelId`) pada hook `useGenerateStudio` (`apps/web/hooks/use-generate-studio.ts:721-742`) menggunakan utilitas `studio-config.ts` (`apps/web/lib/studio-config.ts:50-80`) dengan mekanisme *read-once* dan TTL 30 menit.
13. **Siklus Hidup Teks Prompt Studio (Reset on Success, Preserve on Failure)**: Textarea prompt dan referensi gambar (`selectedRefs`) dikunci (`disabled`) selama proses inferensi aktif (`isGenerating`). Teks prompt dan `selectedRefs` otomatis dikosongkan ke kanvas baru HANYA jika job berstatus `succeeded`. Jika job berstatus `failed` atau `canceled`, prompt dan `selectedRefs` tetap dipertahankan 100% di dalam state agar pengguna dapat mengoreksi prompt tanpa mengetik ulang dari awal (`apps/web/hooks/use-generate-studio.ts:764-770`, `apps/web/views/app/generate/components/generate-studio.tsx:396-404`).

---

## Tidak Boleh Dilakukan

Batasan teknis mutlak yang dilarang keras di dalam domain `guardian-generate`:

1. **DILARANG Mengekspos Nama Model Upstream atau Provider ke Endpoint Publik/Browser**:
   - Berdasarkan aturan mutlak `AGENTS.md:104`, dilarang keras menyebut atau membeberkan nama model pihak ketiga (seperti OpenAI, Flux, Fal, Siray, Wan, Seedance, GPT, Bytedance, Alibaba) pada endpoint publik yang diakses peramban (`GET /api/catalog/generate`, `GET /customer/models`, `GET /customer/generated-lists`). Browser hanya boleh menerima identifier abstrak kanonik.
2. **DILARANG Mengabaikan Rasio Aspek Pilihan Pengguna atau Fallback ke 1:1**:
   - Berdasarkan `AGENTS.md:105`, adapter penyedia inferensi dilarang membiarkan dimensi gambar kembali ke default 1024x1024 (1:1) saat pengguna secara eksplisit memilih aspek non-square (`9:16`, `16:9`, `2:3`, `3:2`). Adapter wajib mengonversi aspek kanonik ke format spesifik model provider.
3. **DILARANG Menerapkan Cooldown pada Pekerjaan yang Gagal (Failed Jobs)**:
   - Pengguna yang mengalami kegagalan inferensi (akibat kesalahan provider, timeout, atau storage) tidak boleh dihukum dengan masa tunggu cooldown. Kolom `user.nextGenerateAt` tidak boleh diperbarui jika job berstatus `failed` (`apps/worker/src/store.ts:135-141`).
4. **DILARANG Memotong Koin Permanen Sebelum Inferensi Berhasil**:
   - Pemotongan koin wajib mengikuti protokol ADR 0008: poin hanya ditahan (`hold`) saat submit. Pemotongan permanen (`capture`) hanya dieksekusi setelah berkas output berhasil tersalin ke Object Storage. Jika gagal, poin wajib dibebaskan (`releaseJob`) (`apps/worker/src/process-job.ts:392-432`).
5. **DILARANG Menyediakan Akses Public-Read Bucket / Direct CDN URL Tanpa Sesi**:
   - Berdasarkan `AGENTS.md:100`, dilarang mengonfigurasi bucket penyimpanan publik (*public-read*). Seluruh biner gambar dan video wajib dialirkan melalui endpoint privat internal terautentikasi (`/customer/generated/:id/file`, `/customer/uploads/:id/file`).
6. **DILARANG Mengaktifkan Face Swap Orang Nyata secara Default**:
   - Sesuai `AGENTS.md:101`, manipulasi face swap wajah orang nyata dilarang keras diimplementasikan sebagai fitur default tanpa konsensus produk baru dan dokumen ADR resmi.
7. **DILARANG Mengizinkan Unggahan Melebihi Batas 5 MB**:
   - Berkas unggahan pengguna dibatasi secara tegas maksimal 5 MB (`UploadConfig.limits.maxSizeBytes: 5 * 1024 * 1024`). Permintaan dengan ukuran lebih besar wajib ditolak (`packages/core/src/config/upload.config.ts:8`, `apps/api/src/uploads/service.ts:100-140`).
8. **DILARANG Melakukan Paginasi atau Penyaringan Data di Sisi Klien (Client-Side Pagination)**:
   - Sesuai `AGENTS.md:103` dan ADR 0018, galeri perpustakaan media `/customer/library` wajib menggunakan paginasi server-side berbasis SQL (default 20 item/halaman) (`apps/api/src/jobs/service.ts:258-450`).
9. **DILARANG Melakukan Auto-Submit pada Funnel Auto-Fill (`satulabs:pending_remix`)**:
   - Hook `useGenerateStudio` saat membaca `satulabs:pending_remix` DILARANG KERAS memanggil fungsi `handleSubmit()` atau mengirim request `POST /api/jobs` secara otomatis. Pengguna wajib memeriksa konfigurasi dan menekan tombol buat secara manual (`apps/web/hooks/use-generate-studio.ts:721-742`).
10. **DILARANG Menggabungkan Antrean Inferensi AI dengan Antrean Non-Inferensi**:
   - Antrean BullMQ utama inferensi AI `generate` wajib terisolasi penuh dari pekerjaan broadcast email massal `legal-notify` (`apps/worker/src/legal-notify.ts:12-132`).
11. **DILARANG Membaca Riwayat Job atau Mengubah Status Antrean Inferensi Otomatis dari Saluran Bantuan**:
   - Halaman pengaduan `/app/support` tidak memanggil endpoint daftar job (`GET /api/jobs` / `GET /api/library`) maupun memutasi antrean BullMQ `generate` atau `user.nextGenerateAt` (cooldown) saat pelanggan menyertakan ID Job secara manual. Pengecekan status pengerjaan AI dilakukan secara manual oleh tim admin melalui `/admin/jobs/:id` (`docs/architecture/TASK-20261030-CUSTOMER-SUPPORT.arch.md:32-35`).

---

## Invariant & ADR

Kumpulan aturan arsitektur terkunci yang wajib dipatuhi:

1. **ADR 0008 (Siklus Kredit Hold/Capture/Release)**:
   - Poin dikunci dengan entri `hold` berstatus `pending` di tabel `LedgerEntry` saat job diterima (`POST /jobs`).
   - Saat worker sukses, entri `hold` diubah menjadi `void` dan entri `capture` dicatat `posted`.
   - Saat worker gagal, entri `hold` diubah menjadi `void` dan entri `release` dicatat `posted`.
   - *Bukti:* `docs/adr/0008-credits-hold.md:1-16`, `packages/wallet/src/ledger.ts:177-257`, `apps/worker/src/process-job.ts:392-432`.
2. **ADR 0018 (Paginasi, Pengurutan, dan Penyaringan Sisi Server)**:
   - Daftar galeri media pada rute `/app/library` dan endpoint `/customer/library` wajib mengimplementasikan parameter `limit` (default 20, maks 100), `offset`, `type`, `sort`, `order`, dan `q` langsung pada kueri basis data.
   - *Bukti:* `docs/adr/0018-server-side-pagination-sorting-filtering.md:1-50`, `apps/api/src/jobs/service.ts:258-275`.
3. **Pemberitahuan Asinkron & Navigasi Teridentifikasi (.gemini/steering/ASYNC_JOB_TRACKING.md)**:
   - Setiap aksi pembuatan pekerjaan inferensi di luar studio (seperti modal perpustakaan atau detail media) wajib meneruskan parameter `jobId` di URL navigasi (`router.push('/app/generate?jobId=' + jobId)`) dan menginvalidasi query `generatedJobs`, `library`, dan `wallet`.
   - Hook `useGenerateStudio` wajib membaca `urlJobId` pada initial render dan mengonfigurasi `staleTime: 0` serta `refetchOnMount: "always"`.
   - *Bukti:* `.gemini/steering/ASYNC_JOB_TRACKING.md:1-17`, `apps/web/hooks/use-generate-studio.ts:100-140`.
4. **Kebijakan Retensi Media 14 Hari**:
   - Berkas biner media hasil inferensi disimpan selama maksimal 14 hari sejak pembuatan (`RETENTION_MS = 14 * 24 * 60 * 60 * 1000`). Pekerja retensi berkala menghapus objek biner dari storage setelah melewati masa retensi (`purgedAt`), sementara riwayat teks prompt tetap dipertahankan.
   - *Bukti:* `apps/worker/src/process-job.ts:37`, `apps/worker/src/retention.ts:1-120`, `prisma/schema.prisma:224-226`.

---

## Kode Error

Daftar kode kesalahan terstandarisasi yang diterbitkan oleh domain Studio AI, Eksekusi Job & Media Library:

### Kode Error API Submit & Validasi (HTTP Status)

| Kode | HTTP Status | Identifier | Deskripsi / Penyebab | Rujukan Bukti |
|---|---|---|---|---|
| `B001` | 409 | `JOB_IN_PROGRESS` | Masih ada pekerjaan pengerjaan AI yang sedang berjalan (queued/running) untuk pengguna ini | `packages/core/src/errors.ts:31` & `apps/api/src/jobs/service.ts:67-72` |
| `B002` | 429 | `COOLDOWN` | Pengguna masih dalam masa jeda peredam (*cooldown*) antargenerasi | `packages/core/src/errors.ts:32` & `apps/api/src/jobs/service.ts:58-65` |
| `B003` | 402 | `INSUFFICIENT_POINTS` | Saldo koin pengguna tidak mencukupi untuk biaya model yang dipilih | `packages/core/src/errors.ts:33` & `packages/wallet/src/ledger.ts:259-263` |
| `A031` | 403 | `SPICY_MODE_REQUIRED` | Model memerlukan izin Spicy Mode yang belum diaktifkan pada profil pengguna | `packages/core/src/errors.ts:25` & `apps/api/src/jobs/service.ts:50-56` |
| `A030` | 403 | `UPLOAD_POLICY_REQUIRED` | Pengguna belum menyetujui kebijakan pengunggahan media | `packages/core/src/errors.ts:24` & `packages/core/src/config/responses.config.ts:132-136` |
| `E001` | 503 | `NOT_READY` | Layanan penyimpanan Object Storage atau basis data belum siap | `packages/core/src/errors.ts:48` & `apps/api/src/jobs/service.ts:33-40` |
| `E002` | 400 | `VALIDATION_ERROR` | Parameter prompt kosong, rasio aspek salah, atau input tidak sesuai skema | `packages/core/src/errors.ts:49` & `apps/api/src/chat/magic-prompt.ts:31-36` |
| `E003` | 404 | `NOT_FOUND` | Pekerjaan (*Job*), aset output, atau berkas unggahan tidak ditemukan | `packages/core/src/errors.ts:50` & `apps/api/src/jobs/service.ts:175` |
| `E005` | 400 | `UPLOAD_STREAM_ERROR` | Kesalahan pembacaan stream multipart berkas unggahan pengguna | `packages/core/src/errors.ts:52` & `apps/api/src/routes/uploads.ts:135-170` |

### Kode Error Terminal Pekerjaan Worker (`Job.errorCode`)

| Kode | Identifier | Deskripsi / Penyebab | Rujukan Bukti |
|---|---|---|---|
| `W001` | `PROVIDER_NOT_CONFIGURED` | Kunci API atau konfigurasi adapter provider AI belum terpasang | `packages/core/src/errors.ts:57` & `apps/worker/src/failure-source.ts:15-30` |
| `W002` | `PROVIDER_POLICY` | Prompt atau input ditolak oleh penyaring keamanan (*content policy*) provider sejati (kesalahan parameter teknis seperti `InvalidParameter` wajib dialihkan ke `W004`) | `packages/core/src/errors.ts:58`, `packages/providers-siray/src/map.ts:24-36` & `apps/worker/src/failure-source.ts:32-45` |
| `W003` | `PROVIDER_TIMEOUT` | Waktu komputasi inferensi melampaui batas batas waktu maksimal yang ditentukan | `packages/core/src/errors.ts:59` & `apps/worker/src/process-job.ts:380-410` |
| `W004` | `PROVIDER_ERROR` | Provider pihak ketiga mengembalikan respons galat komputasi (*unhandled error*) atau penolakan parameter teknis (`InvalidParameter`) | `packages/core/src/errors.ts:60`, `packages/providers-siray/src/map.ts:33-36` & `apps/worker/src/failure-source.ts:48-65` |
| `W005` | `PROVIDER_UNAVAILABLE` | Server penyedia pihak ketiga sedang down atau mengalami kelebihan beban | `packages/core/src/errors.ts:61` & `apps/worker/src/failure-source.ts:66-78` |
| `W006` | `OUTPUT_COPY_FAILED` | Gagal mengunduh bita hasil inferensi atau gagal menyimpan ke Object Storage | `packages/core/src/errors.ts:62` & `apps/worker/src/process-job.ts:388` |
| `W007` | `CIRCUIT_BREAKER_OPEN` | Pemutus sirkuit (*circuit breaker*) aktif memblokir pengiriman akibat lonjakan kegagalan beruntun | `packages/core/src/errors.ts:63` & `apps/worker/src/failure-source.ts:80-90` |
