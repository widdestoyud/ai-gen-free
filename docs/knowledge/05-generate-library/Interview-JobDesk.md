---
feature: generate
guardian: guardian-generate
doc_type: interview
source_commit: cb5f3d9
updated: 2026-10-23
tags: [guardian/generate, doc/interview]
---

> [!WARNING] Diekstrak dari commit cb5f3d9. Perubahan generate/library yang belum di-commit di main saat 2026-10-23 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Job Desk & Wawancara Domain: Studio AI, Eksekusi Job & Media Library (Generate)

Tanggal: 2026-10-23 · Penanggung Jawab: guardian-generate

## Ringkasan Job Desk

- Bertanggung jawab penuh atas siklus hidup pekerjaan pembuatan media AI (*generation jobs*): validasi parameter, penerimaan submit job asinkron dengan respons HTTP 202 `Accepted` dan `job_id`, serta penegakan batas 1 job aktif per pengguna (`apps/api/src/routes/jobs.ts:320-365`, `apps/api/src/jobs/service.ts:13-162`).
- Mengoperasikan katalog model abstrak (*abstract model catalog*) dengan kepatuhan mutlak pada aturan `AGENTS.md:104` yang melarang keras ekspos nama model upstream (OpenAI, Flux, Fal, Siray, Wan, Seedance) atau nama provider ke antarmuka publik/browser (`apps/api/src/jobs/catalog.ts:111-132`, `apps/api/src/jobs/catalog.ts:220-265`).
- Berkoordinasi dengan domain billing untuk penahanan dan penyelesaian poin komputasi: menahan poin saat submit job (`holdForJob`), memotong poin saat sukses (`captureJob`), dan mengembalikan poin saat gagal (`releaseJob`) (`apps/api/src/jobs/service.ts:80-113`, `apps/worker/src/process-job.ts:392-432`).
- Mengelola siklus jeda peredam (*cooldown lifecycle*): masa tunggu cooldown hanya diterapkan setelah inferensi berhasil (*success*), dikonfigurasi dinamis oleh administrator melalui `generate_cooldown_seconds`, dan pekerjaan yang gagal (*failed*) tidak pernah dikenai cooldown (`apps/worker/src/process-job.ts:393-396`, `apps/worker/src/store.ts:142-146`, `apps/api/src/routes/admin.ts:267-295`).
- Menyediakan kanal siaran progres realtime Server-Sent Events (SSE) `/customer/generated/:jobId/events` dan `/customer/jobs/:jobId/events` tanpa polling klien, dengan heartbeat denyut berkala 15 detik (`apps/api/src/routes/jobs.ts:533-648`).
- Mengoperasikan rute-rute generasi langsung provider: Siray (`/generate/siray/:modelSlug`), Fal (`/generate/falai/:modelSlug`), serta alur manipulasi gambar dan inpainting ber-mask (`/generate/image-edit`, `/generate/inpaint*`) (`apps/api/src/routes/jobs.ts:70-265`).
- Menyediakan layanan asisten prompt berbasis AI: Text Generation / Chat (`/generate/chat`, `/chat/completions`), Magic Prompt enhancer (`/generate/magic-prompt`, `/chat/magic-prompt`), dan manajemen sesi riwayat percakapan pengguna (`apps/api/src/routes/jobs.ts:268-308`, `apps/api/src/chat/magic-prompt.ts:25-73`, `apps/api/src/chat/chat-service.ts:27-120`).
- Menegakkan kamus konversi rasio aspek kanonik sistem `apps/web/lib/aspect-ratio.ts:13-83` dan `apps/worker/src/aspect-ratio.ts:1-48` sesuai `AGENTS.md:105`, mewajibkan adapter provider mengonversi aspek kanonik (`9:16`, `16:9`, `1:1`, `2:3`, `3:2`) tanpa fallback ke 1:1 saat pengguna memilih orientasi non-square.
- Mengelola sistem unggah berkas pelanggan dan admin (`/customer/uploads`, `/admin/uploads`): streaming multipart, kompresi WebP otomatis, batasan ukuran maksimal 5 MB, dan penghapusan lunak (*soft delete*) (`apps/api/src/routes/uploads.ts:132-375`, `apps/api/src/uploads/service.ts:100-530`, `packages/core/src/config/upload.config.ts:6-36`).
- Mengoperasikan Galeri Media Terpadu (`/customer/library`): menggabungkan hasil generasi AI yang berhasil dan unggahan pengguna, menyajikan paginasi server-side SQL (default 20 item/halaman) sesuai ADR 0018, dan menjamin visibilitas hasil upscale/inpainting (`apps/api/src/jobs/service.ts:258-450`, `apps/web/hooks/use-library.ts:80-120`).
- Mengelola keamanan penyimpanan privat melalui port `ObjectStorage`, streaming berkas biner internal tanpa ekspos URL bucket langsung (`/customer/generated/:id/file`, `/customer/uploads/:id/file`), dan siklus retensi otomatis 14 hari (`apps/worker/src/process-job.ts:37`, `apps/worker/src/retention.ts:1-120`).
- Mengelola panel administrasi dan observabilitas tugas AI: pemantauan daftar pekerjaan (`/admin/jobs`), unduhan berkas tugas admin (`/admin/jobs/:id/file`), konfigurasi model AI (`/admin/models`, `/admin/models/settings`), reset cooldown manual (`/admin/users/:id/cooldown/reset`), dan sinkronisasi berkas unggahan (`apps/api/src/routes/admin.ts:267-687`, `apps/web/views/admin/models/components/model-catalog-table.tsx:1-250`).

---

## Interview

### Q1: Tanggung jawab utama (1 kalimat)
> Apa mandat tunggal dari fitur ini di dalam sistem?

Studio AI, Eksekusi Job & Media Library (Generate) bertanggung jawab penuh atas penerimaan tugas inferensi AI asinkron (HTTP 202), proteksi batas 1 job aktif (HTTP 409), orkestrasi pemrosesan antrean BullMQ pada worker, penegakan katalog model abstrak tanpa kebocoran nama upstream, koordinasi siklus kredit hold/capture/release bersama billing, siaran progres realtime via SSE bebas polling, penegakan rasio aspek kanonik, manajemen unggahan media 5 MB, retensi privat 14 hari, serta penyajian Galeri Media terpadu berbasis paginasi server-side.
*Bukti:* `apps/api/src/routes/jobs.ts:320-365`, `apps/api/src/jobs/service.ts:13-162`, `apps/worker/src/process-job.ts:116-415`, `AGENTS.md:104-105`, dan `.gemini/steering/ASYNC_JOB_TRACKING.md:1-17`.

### Q2: Halaman yang dipegang
> Rute halaman apa saja yang secara penuh dimiliki oleh fitur ini?

- `/app` — Halaman landing utama area aplikasi pengguna terautentikasi (`apps/web/app/app/page.tsx:1-5`).
- `/app/generate` — Studio AI utama untuk pembuatan gambar/video, penulisan prompt, pemilihan model abstrak, aspek rasio, magic prompt, inpainting, dan animasi status skeleton pengerjaan (`apps/web/app/app/generate/page.tsx:1-35`, `apps/web/views/app/generate/components/generate-studio.tsx:1-600`).
- `/app/library` — Galeri perpustakaan media terpadu pengguna yang menampilkan hasil karya generasi dan berkas unggahan dengan paginasi server-side, filter tipe, pencarian, slider komparasi gambar, dan modal aksi upscale/inpaint (`apps/web/app/app/library/page.tsx:1-17`, `apps/web/views/app/library/components/library-view.tsx:1-450`, `apps/web/views/app/library/components/media-detail-modal.tsx:1-650`).
- `/jobs/[id]` — Halaman mandiri pemantauan status pekerjaan spesifik pelanggan dengan polling fallback atau streaming progres dan tampilan hasil akhir (`apps/web/app/jobs/[id]/page.tsx:1-25`, `apps/web/views/jobs/components/job-client.tsx:1-123`).
- `/admin/models` — Halaman manajemen katalog model AI, konfigurasi model default per mode, aktivasi/deaktivasi model, dan pengaturan biaya poin (`apps/web/app/admin/models/page.tsx:1-30`, `apps/web/views/admin/models/components/model-catalog-table.tsx:1-250`, `apps/web/views/admin/models/components/model-defaults-form.tsx:1-180`).
- `/admin/jobs` — Halaman pemantauan seluruh pekerjaan inferensi AI sistem dengan filter status, penyedia, pencarian pengguna, dan penampil detail log tugas (`apps/web/app/admin/jobs/page.tsx:1-25`, `apps/web/views/admin/jobs/components/jobs-list.tsx:1-350`).
- `/admin/jobs/[id]` — Halaman rincian mendalam pekerjaan inferensi admin yang menyajikan payload parameter mentah, kunci penyimpanan, riwayat transisi status, dan berkas output biner (`apps/web/app/admin/jobs/[id]/page.tsx:1-25`, `apps/web/views/admin/jobs/components/job-detail.tsx:1-88`).
- Section Cooldown pada `/admin/settings` — Kontrol konfigurasi durasi jeda peredam antargenerasi (`generate_cooldown_seconds`) yang dikonsumsi dari halaman pengaturan umum (`apps/web/views/admin/settings/components/settings-form.tsx:28-45`).
*Bukti:* `docs/knowledge/00-MOC.md:60-66`.

### Q3: Hook & controller
> Hook React atau controller frontend apa saja yang menjadi tumpuan logika pada halaman domain ini?

- `useGenerateStudio` (`apps/web/hooks/use-generate-studio.ts:1-1351`): Controller utama studio generate. Mengelola form prompt, pemilihan model abstrak, aspek rasio, pembacaan parameter URL `jobId` via `useSearchParams` (RCA 20261005), langganan streaming SSE `/api/generate/:id/events`, transisi state loading skeleton, penegakan cooldown timer, serta eksekusi invalidasi cache ganda (`generatedJobs`, `library`, `wallet`) saat job sukses.
- `useLibrary` (`apps/web/hooks/use-library.ts:1-447`): Controller galeri media. Berkomunikasi dengan `/api/customer/library` menggunakan `staleTime: 10_000` dan `refetchOnMount: true` (RCA 20261006), mengelola paginasi server-side (20 item/halaman), filter tab (`all`, `images`, `videos`, `uploads`), pencarian kata kunci, serta seleksi item aktif.
- `useImageViewer` (`apps/web/hooks/use-image-viewer.ts:1-150`): Controller penampil modal pratinjau media resolusi tinggi, zooming, panning kanvas, dan navigasi antargambar.
- `InpaintEditorModal` Controller (`apps/web/views/app/library/components/inpaint/inpaint-editor-modal.tsx:1-320`): Controller interaktif kanvas masking inpaint berbasis `MaskCanvas` (`apps/web/views/app/library/components/inpaint/mask-canvas.tsx:1-250`) untuk menggambar mask kuas, mengekspor mask PNG biner, dan memicu `POST /api/generate/inpaint`.
- `MediaDetailModal` Controller (`apps/web/views/app/library/components/media-detail-modal.tsx:1-650`): Controller modal detail media di library yang memicu aksi 4x Upscale dengan meneruskan `jobId` ke router (`router.push('/app/generate?jobId=...')`) serta menginvalidasi query cache seketika sesuai aturan kemudi `.gemini/steering/ASYNC_JOB_TRACKING.md:1-17`.
- `JobClient` (`apps/web/views/jobs/components/job-client.tsx:1-123`): Controller halaman pemantauan `/jobs/[id]` untuk pengguna tamu/pelanggan yang mengelola polling interval 1.5 detik hingga job berstatus terminal.

### Q4: Komponen & UI view
> Komponen UI dan view utama apa saja yang menyusun antarmuka fitur ini?

- `GenerateStudio` (`apps/web/views/app/generate/components/generate-studio.tsx:1-600`): Shell antarmuka studio yang menyatukan area masukan prompt, tombol Magic Prompt, pemilih model accordion, dropdown aspek rasio kanonik (`GenerateAspectMenu`), opsi durasi/resolusi video (`GenerateVideoMenu`), dan kanvas hasil generasi.
- `GenerateSkeleton` & `StudioSkeleton` (`apps/web/views/app/generate/components/generate-skeleton.tsx:1-240`, `apps/web/views/app/generate/components/studio-skeleton.tsx:1-17`): Komponen animasi gelombang (*wave pulse*) dan progress bar persentase (0–100%) selama inferensi AI berlangsung di worker.
- `GenerateResultModal` (`apps/web/views/app/generate/components/generate-result-modal.tsx:1-350`): Dialog pop-up hasil kreasi gambar/video yang memuat tombol unduh berkas privat, tombol upscale cepat, dan opsi salin URL.
- `GenerateLibraryModal` (`apps/web/views/app/generate/components/generate-library-modal.tsx:1-480`): Modal drawer perpustakaan cepat di dalam studio untuk memilih gambar referensi Image-to-Image (I2I) atau Image-to-Video (I2V) tanpa harus meninggalkan studio.
- `LibraryView` (`apps/web/views/app/library/components/library-view.tsx:1-450`): Antarmuka grid galeri media responsif dengan penanda status, tag model, badge durasi video, dan navigasi pagination bar.
- `MediaDetailModal` (`apps/web/views/app/library/components/media-detail-modal.tsx:1-650`): Dialog komprehensif inspeksi metadata media (prompt lengkap, seed, rasio, waktu pembuatan, ukuran berkas) disertai aksi unduh, hapus (*soft delete*), inpaint, dan upscale.
- `ImageCompareSlider` (`apps/web/views/app/library/components/image-compare-slider.tsx:1-140`): Komponen slider perbandingan visual sebelum vs sesudah upscale 4x atau inpaint.
- `ModelCatalogTable` & `ModelDefaultsForm` (`apps/web/views/admin/models/components/model-catalog-table.tsx:1-250`, `apps/web/views/admin/models/components/model-defaults-form.tsx:1-180`): Komponen admin untuk mengonfigurasi matriks model AI sistem.
- `JobsList` & `JobDetail` (`apps/web/views/admin/jobs/components/jobs-list.tsx:1-350`, `apps/web/views/admin/jobs/components/job-detail.tsx:1-88`): Komponen tabel antrean pengerjaan admin dan lembar inspeksi kesalahan teknis.

### Q5: Endpoint Fastify backend
> Endpoint API apa saja yang secara eksklusif dimiliki oleh domain Generate?

- **Submit & Orkestrasi Job**:
  - `POST /jobs` (alias `/api/jobs`, `/api/generate`): Menerima pembuatan tugas inferensi AI standar, menahan saldo via billing ledger, dan mengembalikan HTTP 202 `Accepted` + `job_id` (`apps/api/src/routes/jobs.ts:320-365`, `apps/api/src/jobs/service.ts:13-162`).
  - `POST /generate/siray/:modelSlug` (alias `/api/generate/siray/:modelSlug`): Pembuatan tugas khusus adapter penyedia Siray (`apps/api/src/routes/jobs.ts:70-158`).
  - `POST /generate/falai/:modelSlug` & `POST /generate/fal/:modelSlug` (alias `/api/generate/falai/:modelSlug`, `/api/generate/fal/:modelSlug`): Pembuatan tugas khusus adapter penyedia Fal.ai (`apps/api/src/routes/jobs.ts:160-190`).
  - `POST /generate/image-edit`, `/generate/image-edit/:modelSlug`, `/generate/inpaint-qwen`, `/generate/inpaint-zit`, `/generate/inpaint`, `/generate/inpaint/:modelSlug` (alias rute `/api/generate/image-edit*`, `/api/generate/inpaint*`): Pembuatan tugas transformasi citra, edit gambar, dan inpainting ber-mask (`apps/api/src/routes/jobs.ts:192-265`).
- **Inspeksi, Streaming Progres & Berkas**:
  - `GET /customer/generated/:jobId` (alias `/api/generate/:id`, `/api/jobs/:id`, `/api/customer/generated/:id`): Mengambil metadata dan status pekerjaan milik pengguna (`apps/api/src/routes/jobs.ts:432-441`, `apps/api/src/jobs/service.ts:164-219`).
  - `PATCH /customer/generated/:jobId` (alias `/api/generate/:id`, `/api/customer/generated/:id`): Mengubah alias atau judul pekerjaan pengguna (`apps/api/src/routes/jobs.ts:443-475`, `apps/api/src/jobs/service.ts:512-545`).
  - `GET /customer/generated/:jobId/file` (alias `/api/generate/:id/file`, `/api/jobs/:id/file`): Mengalirkan (*stream*) bita mentah berkas output gambar/video dari `ObjectStorage` secara privat dengan header MIME inline (`apps/api/src/routes/jobs.ts:477-526`, `apps/api/src/jobs/service.ts:452-510`).
  - `GET /customer/generated/:jobId/events` & `GET /customer/jobs/:jobId/events` (alias `/api/generate/:id/events`, `/api/jobs/:id/events`): Kanal Server-Sent Events (SSE) realtime untuk siaran progres (0–100%) dan hasil akhir tugas (`apps/api/src/routes/jobs.ts:533-648`).
  - `GET /customer/generated-lists` (alias `/api/generate`, `/api/jobs`): Daftar pekerjaan terbaru pengguna (`apps/api/src/routes/jobs.ts:367-372`).
  - `GET /customer/library` (alias `/api/library`, `/api/customer/library`): Mengambil daftar gabungan media hasil kreasi dan unggahan dengan paginasi server-side (default 20/halaman) (`apps/api/src/routes/jobs.ts:374-430`, `apps/api/src/jobs/service.ts:258-450`).
- **Katalog Model Abstrak**:
  - `GET /customer/models` (alias `/api/catalog/generate`): Mengambil daftar model AI aktif publik yang hanya menyajikan identifier abstrak kanonik (`t2i-standard`, `video-standard`, dll.) tanpa mengekspos nama upstream (`apps/api/src/routes/jobs.ts:310-318`, `apps/api/src/jobs/catalog.ts:220-265`).
- **Chat & Magic Prompt**:
  - `POST /generate/chat` & `POST /chat/completions` (alias `/api/generate/chat`): Eksekusi percakapan AI dan pelengkapan teks melalui engine internal Kelontong (`apps/api/src/routes/jobs.ts:268-272`, `apps/api/src/chat/chat-service.ts:27-120`).
  - `POST /generate/magic-prompt` & `POST /chat/magic-prompt` (alias `/api/generate/magic-prompt`, `/api/chat/magic-prompt`): Peningkatan kualitas prompt visual secara otomatis (`apps/api/src/routes/jobs.ts:270-272`, `apps/api/src/chat/magic-prompt.ts:25-73`).
  - `GET /customer/chat/sessions` (alias `/api/chat/sessions`): Mengambil daftar sesi percakapan chat milik pengguna (`apps/api/src/routes/jobs.ts:273-284`).
  - `GET /customer/chat/sessions/:sessionId`: Mengambil riwayat pesan dari sesi percakapan tertentu (`apps/api/src/routes/jobs.ts:286-296`).
  - `DELETE /customer/chat/sessions/:sessionId`: Menghapus sesi percakapan beserta seluruh pesannya (`apps/api/src/routes/jobs.ts:298-308`).
- **Unggahan Pengguna (Uploads)**:
  - `POST /customer/uploads` (alias `/api/customer/uploads`, `/api/customer-uploads`): Menerima berkas gambar referensi multipart, validasi MIME/ukuran 5 MB, kompresi WebP, dan simpan ke storage (`apps/api/src/routes/uploads.ts:132-174`, `apps/api/src/uploads/service.ts:100-240`).
  - `GET /customer/uploads` (alias `/api/customer/uploads`, `/api/customer-uploads`, `/api/customer-images`): Mengambil daftar unggahan gambar aktif pengguna (`apps/api/src/routes/uploads.ts:176-188`, `apps/api/src/uploads/service.ts:340-390`).
  - `GET /customer/uploads/:id/file` (alias `/api/customer/uploads/:id/file`, `/api/customer-uploads/:id/file`, `/api/customer-images/:id/file`): Mengalirkan berkas biner unggahan pengguna secara privat (`apps/api/src/routes/uploads.ts:190-240`, `apps/api/src/uploads/service.ts:275-305`).
  - `DELETE /customer/uploads/:id` (alias `/api/customer/uploads/:id`, `/api/customer-uploads/:id`, `/api/customer-images/:id`): Melakukan soft delete berkas unggahan pengguna (`apps/api/src/routes/uploads.ts:242-253`, `apps/api/src/uploads/service.ts:455-487`).
  - `PATCH /customer/uploads/:id` (alias `/api/customer/uploads/:id`, `/api/customer-uploads/:id`, `/api/customer-images/:id`): Mengubah alias berkas unggahan pengguna (`apps/api/src/routes/uploads.ts:256-267`, `apps/api/src/uploads/service.ts:535-570`).
- **Endpoint Administratif**:
  - `GET /admin/models` (alias `/api/admin/models`): Daftar seluruh model di basis data untuk admin (`apps/api/src/routes/admin.ts:634-644`).
  - `GET /admin/models/settings` & `PUT /admin/models/settings` (alias `/api/admin/models/settings`): Membaca dan memperbarui penetapan model default per mode (`apps/api/src/routes/admin.ts:589-632`).
  - `GET /admin/model/:provider/list`: Daftar model spesifik per provider (`apps/api/src/routes/admin.ts:646-681`).
  - `PATCH /admin/model/:modelCatalogId` & `PUT /admin/model/:modelCatalogId` (alias `/api/admin/model/:id`, `/api/admin/models/:id`): Mengubah konfigurasi biaya poin, status enabled, atau spicy pada satu model (`apps/api/src/routes/admin.ts:683-687`).
  - `GET /admin/jobs` (alias `/api/admin/jobs`): Daftar pekerjaan seluruh sistem dengan paginasi server-side dan filter provider/status (`apps/api/src/routes/admin.ts:482-492`).
  - `GET /admin/jobs/:id` (alias `/api/admin/jobs/:id`): Mengambil rincian mendalam pekerjaan admin (`apps/api/src/routes/admin.ts:494-508`).
  - `GET /admin/jobs/:id/file` (alias `/api/admin/jobs/:id/file`): Mengalirkan berkas output biner tugas untuk inspeksi admin (`apps/api/src/routes/admin.ts:510-530`).
  - `GET /admin/settings/generate_cooldown_seconds` & `PUT /admin/settings/generate_cooldown_seconds` (alias `/api/admin/settings/generate_cooldown_seconds`): Membaca dan menetapkan durasi detik cooldown global (`apps/api/src/routes/admin.ts:267-295`).
  - `POST /admin/users/:id/cooldown/reset`: Mereset paksa masa tunggu cooldown seorang pengguna menjadi nol (`apps/api/src/routes/admin.ts:402-421`).
  - `POST /admin/uploads`, `GET /admin/uploads`, `GET /admin/uploads/:id/file`, `DELETE /admin/uploads/:id`, `PATCH /admin/uploads/:id`, `POST /admin/uploads/sync` (alias rute `/api/admin/uploads*`): Pengelolaan berkas unggahan aset administratif (`apps/api/src/routes/uploads.ts:271-375`).

### Q6: State & Data Store
> Model Prisma, tabel database, serta cache/state apa saja yang dikelola langsung?

- Model `Job` (`prisma/schema.prisma:179-212`): Menyimpan rekaman tugas inferensi AI (`id`, `userId`, `mode`, `status`, `cost`, `modelId`, `providerId`, `prompt`, `params`, `queuePosition`, `progressPct`, `providerJobId`, `idempotencyKey`, `finishedAt`, `nextGenerateAt`), dengan indeks unik `@@unique([userId, idempotencyKey])` dan indeks performa `@@index([userId, status, createdAt])`, `@@index([status, createdAt])`.
- Model `JobAsset` (`prisma/schema.prisma:214-232`): Menyimpan aset biner yang dihasilkan (`jobId`, `storageKey`, `contentType`, `bytes`, `width`, `height`, `kind: "output"`, `expiresAt`, `purgedAt`), dengan batas retensi 14 hari dan indeks unik `@@unique([jobId, kind])`.
- Model `Upload` (`prisma/schema.prisma:331-352`): Menyimpan berkas gambar yang diunggah pengguna/admin (`userId`, `actor`, `alias`, `storageKey`, `contentType: "image/webp"`, `bytes`, `width`, `height`, `expiresAt`, `deletedAt`, `purgedAt`), mendukung soft delete.
- Model `ModelCatalog` (`prisma/schema.prisma:301-315`): Menyimpan katalog model AI (`mode`, `modelId`, `displayName`, `providerId`, `costPoints`, `videoConfigPoints`, `enabled`, `isSpicy`), dengan indeks unik `@@unique([mode, modelId])`.
- Model `ChatSession` & `ChatMessage` (`prisma/schema.prisma:415-436`): Menyimpan sesi percakapan chat interaktif dan riwayat pesan berbasis peran (`role: "user" | "assistant" | "system"`).
- Kunci `AppSetting` (`prisma/schema.prisma:394-406`): `generate_cooldown_seconds` (durasi cooldown) dan `default_generation_models` (konfigurasi model default per mode).
- Antrean BullMQ & Redis: Antrean `generate` (`apps/api/src/routes/jobs.ts:66-68`, `apps/worker/src/index.ts:1-120`) dan kanal pub/sub Redis `job-events:${jobId}` (`apps/worker/src/process-job.ts:399-412`).

### Q7: Boundary & Non-Tanggung-Jawab
> Batasan apa yang secara tegas berada di luar kewenangan domain Generate?

- **Kalkulasi & Saldo Dompet**: Domain generate **TIDAK** menghitung saldo akhir pengguna secara mandiri dan tidak mengubah buku besar secara sepihak. Generate wajib memanggil API ledger domain billing (`computeBalance`, `assertEnoughPoints`, `holdForJob`, `captureJob`, `releaseJob`) (`packages/wallet/src/ledger.ts:32-257`).
- **Pembayaran, Paket Koin & Checkout**: Domain generate tidak mengurus pembuatan invoice, integrasi payment gateway, verifikasi webhook, atau penetapan harga paket koin publik. Seluruh aspek finansial eksternal dipegang oleh domain `order` (`apps/api/src/routes/wallet.ts:204-217`) dan `billing` (`apps/api/src/wallet/service.ts:512-594`).
- **Autentikasi & Pengguna**: Validasi kredensial login, pendaftaran pengguna, sesi NextAuth, pengiriman OTP, dan reset password dikelola oleh domain `auth` (`apps/api/src/routes/auth.ts:1-450`).
- **Face Swap Orang Nyata**: Sesuai `AGENTS.md:101`, fitur face swap orang nyata dilarang keras diaktifkan sebagai perilaku default tanpa keputusan produk baru dan dokumen ADR resmi.
- **Penyimpanan Publik**: Domain generate tidak menyediakan tautan publik mentah ke bucket storage (`public-read`). Seluruh berkas wajib dialirkan melalui endpoint privat dengan autentikasi sesi (`AGENTS.md:100`, `apps/api/src/routes/jobs.ts:477-526`).

### Q8: Dependensi hulu/hilir
> Komponen apa yang menyuplai data ke fitur ini, dan komponen apa yang mengonsumsinya?

- **Hulu (Upstream Providers)**:
  - Domain `auth`: Menyuplai sesi pengguna terautentikasi (`requireUser`) dan flag preferensi pengguna (`spicyModeEnabled`).
  - Domain `billing`: Menyuplai pengecekan saldo koin (`computeBalance`) serta fungsi mutasi penahanan kredit (`holdForJob`).
  - Penyedia Eksternal AI (`packages/providers-siray`, `packages/providers-fal`): Menjalankan inferensi komputasi model AI pihak ketiga.
  - LLM Engine Kelontong (`apps/api/src/chat/kelontong.ts:1-90`): Menyuplai pemrosesan teks untuk Magic Prompt dan Chat completions.
  - Driver `ObjectStorage` (`packages/storage/src/s3-compatible.ts:1-120`): Menyimpan bita gambar dan video biner mentah.
- **Hilir (Downstream Consumers)**:
  - Antarmuka Studio AI (`apps/web/views/app/generate/components/generate-studio.tsx:1-600`): Mengonsumsi `POST /jobs`, `GET /customer/models`, `GET /customer/generated/:id/events`.
  - Galeri Media Library (`apps/web/views/app/library/components/library-view.tsx:1-450`): Mengonsumsi `GET /customer/library` dan `DELETE /customer/uploads/:id`.
  - Domain `billing`: Mengonsumsi `GET /api/generate/:id` untuk menampilkan modal rincian pengerjaan tugas AI saat pengguna memeriksa baris riwayat mutasi kredit (`apps/web/views/app/billing/components/credit-history.tsx:108`, `apps/web/views/app/billing/components/task-detail-modal.tsx:40-60`).
  - Domain `home`: Mengonsumsi katalog publik abstrak untuk menyajikan galeri percontohan dan kartu harga tanpa membocorkan nama upstream model.
  - Dashboard Admin (`apps/web/views/admin/jobs/components/jobs-list.tsx:1-350`, `apps/web/views/admin/models/components/model-catalog-table.tsx:1-250`): Mengonsumsi endpoint admin jobs dan models.

### Q9: Proteksi & Integritas
> Mekanisme pengamanan data, idempotensi, transaksi ACID, dan pencegahan kecurangan apa yang ditegakkan?

- **Penegakan Batas 1 Job Aktif per Pengguna (HTTP 409)**: Sebelum memasukkan pekerjaan baru ke database, sistem memeriksa pekerjaan berstatus `queued` atau `running` milik pengguna yang bersangkutan: `prisma.job.findFirst({ where: { userId, status: { in: [JobStatus.queued, JobStatus.running] } } })`. Jika ditemukan, sistem melempar `AppError(ErrorCodes.JOB_IN_PROGRESS, "Masih ada generate yang berjalan", 409)` (`apps/api/src/jobs/service.ts:67-72`).
- **Kunci Idempotensi Unik**: Setiap request `POST /jobs` mengevaluasi header `Idempotency-Key` atau `X-Idempotency-Key`. Tabel `Job` menerapkan constraint unik komposit `@@unique([userId, idempotencyKey])` (`prisma/schema.prisma:205`). Jika terjadi pengiriman ulang request yang identik, sistem mengembalikan status pekerjaan yang telah dibuat tanpa menduplikasi antrean atau penahanan poin (`apps/api/src/jobs/service.ts:42-47`, `apps/api/src/jobs/service.ts:114-122`).
- **Siklus Kredit ACID Hold/Capture/Release**: Penahanan poin dieksekusi di dalam transaksi Prisma serial yang diawali dengan *pessimistic row locking* `SELECT "userId" FROM "Wallet" WHERE "userId" = ... FOR UPDATE` (`apps/api/src/jobs/service.ts:84-113`). Poin dijamin tidak terpotong permanen jika inferensi worker gagal: fungsi `failGenerateJob` memanggil `wallet.releaseJob` (`apps/worker/src/process-job.ts:432`), sehingga saldo available pengguna kembali utuh.
- **Kerahasiaan Identitas Model Upstream**: Sesuai invariant ketat `AGENTS.md:104`, endpoint publik `GET /customer/models` (`/api/catalog/generate`) dan seluruh respons serialisasi pekerjaan ke frontend menyaring nama model mentah menjadi nama abstrak kanonik melalui `toOpaqueModelId` (`apps/api/src/jobs/catalog.ts:111-132`). Hal ini mencegah kebocoran informasi vendor dan vendor lock-in.
- **Proteksi Aspek Rasio Kanonik**: Sesuai `AGENTS.md:105`, adapter provider wajib mengonversi rasio aspek kanonik (`apps/web/lib/aspect-ratio.ts:13-59`) ke parameter native provider tanpa pernah melakukan fallback diam-diam ke 1:1 saat orientasi non-square dipilih.
- **Penyimpanan Privat & Validasi Ukuran Berkas**: Seluruh berkas hasil dan unggahan disimpan pada bucket privat dan hanya dapat diakses melalui stream biner terautentikasi (`apps/api/src/routes/jobs.ts:477-526`, `apps/api/src/routes/uploads.ts:190-240`). Unggahan dibatasi maksimal 1 berkas dengan ukuran maksimal 5 MB (`packages/core/src/config/upload.config.ts:8`, `apps/api/src/uploads/service.ts:100-140`).

### Q10: Audit Log & Observabilitas
> Bagaimana setiap aksi inferensi, perubahan konfigurasi, dan kesalahan teknis dicatat serta dipantau?

- **Pencatatan Aktivitas Pengguna Non-Blocking**: Submit generasi berhasil dicatat secara terstruktur melalui `recordUserActivity` dengan action `generate.${model.mode}`, mencakup `jobId`, `cost`, `promptPreview`, dan parameter inferensi tanpa memblokir siklus utama (`apps/api/src/jobs/service.ts:127-142`).
- **Klasifikasi Sumber Kesalahan Terstruktur**: Worker menggunakan modul `classifyJobFailure` (`apps/worker/src/failure-source.ts:1-90`) untuk mengklasifikasikan sumber kegagalan apakah berasal dari `provider` (kuota habis, timeout provider, rate limit pihak ketiga), `storage` (gagal salin bita ke Object Storage), atau `app` (kesalahan database internal). Format catatan kesalahan `formatFailureNote` disimpan di rekaman job untuk inspeksi kurasi admin (`apps/worker/src/process-job.ts:434-440`).
- **Pub/Sub Progres Realtime**: Setiap kenaikan progres inferensi di worker disiarkan seketika via Redis `job-events:${job.id}` (`apps/worker/src/process-job.ts:399-412`) yang langsung diteruskan oleh handler SSE ke browser pengguna (`apps/api/src/routes/jobs.ts:533-645`).
- **Audit Administratif**: Perubahan pengaturan model default pada `/admin/models/settings` dan penyesuaian durasi cooldown dicatat ke tabel `AuditLog` (`apps/api/src/routes/admin.ts:284-295`, `apps/api/src/routes/admin.ts:622-632`).

### Q11: Penanganan Kegagalan & Fallback
> Apa yang terjadi saat provider AI pihak ketiga timeout, worker crash, atau penyimpanan offline?

- **Penyelamatan Kredit Pekerjaan Gagal (Automatic Release)**: Jika provider AI gagal, melempar exception, atau waktu pengerjaan habis, worker menangkap error di blok catch dan secara mutlak mengeksekusi `wallet.releaseJob({ userId, jobId, amount })` (`apps/worker/src/process-job.ts:432`). Poin yang ditahan (*held*) dibebaskan seketika, status job diubah menjadi `failed`, dan **tidak ada cooldown yang diterapkan** pada akun pengguna (`apps/worker/src/store.ts:135-141`).
- **Pembersihan Koneksi SSE Menggantung (Heartbeat & Socket Close)**: Endpoint SSE Fastify mengirimkan denyut ping `:ping\n\n` setiap 15 detik dan mendengarkan event socket close `req.raw.on("close")` untuk menghapus subscriber Redis guna mencegah kebocoran koneksi dan memori server (`apps/api/src/routes/jobs.ts:634-644`).
- **Fallback Polling Antarmuka Klien**: Jika koneksi SSE terputus karena gangguan jaringan, controller `useGenerateStudio` memiliki fungsi `checkJobFallback` (`apps/web/hooks/use-generate-studio.ts:310-340`) yang melakukan verifikasi berkala langsung ke `GET /api/generate/:id` hingga pekerjaan selesai.
- **Pencegahan Zombie Job dengan Recovery Worker**: Layanan worker menjalankan scheduler `listCopyPendingJobIds` (`apps/worker/src/store.ts:148-161`) dan rutinitas recovery (`apps/worker/src/recover-copy.ts:1-45`) untuk mendeteksi pekerjaan yang asetnya tertunda disalin dari provider dan menyelesaikannya secara anggun.

### Q12: Evolusi & Utang Teknis
> Apa kompromi desain saat ini dan rencana peningkatan arsitektur ke depan?

- **Skalabilitas Paginasi Gabungan Galeri Media**: Paginasi `/customer/library` saat ini menggabungkan baris tabel `Job` dan `Upload` dengan kueri database paralel dan pemotongan `offset + limit` di memori service (`apps/api/src/jobs/service.ts:340-420`). Untuk skala ratusan ribu aset per akun, arsitektur ini dapat ditingkatkan menjadi materialized view atau tabel `MediaItem` tunggal yang diproyeksikan secara terindeks.
- **Multi-Region Object Storage & Edge Caching**: Saat ini seluruh biner disajikan melalui streaming privat backend Fastify (`apps/api/src/routes/jobs.ts:477-526`). Di masa mendatang, penandatanganan URL CDN privat (*signed cookies/URLs*) dapat diterapkan untuk meringankan beban I/O server Fastify tanpa melanggar kebijakan privasi data.
- **Webhook Provider Asinkron vs Polling Worker**: Saat ini worker melakukan polling status ke provider eksternal setiap beberapa detik (`POLL_INTERVAL_MS` di `apps/worker/src/process-job.ts:122`). Penerapan webhook callback masuk dari provider dapat menghemat trafik antrean dan mempercepat respons status penyelesaian pekerjaan.
