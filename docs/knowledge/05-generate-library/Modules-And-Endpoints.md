---
feature: generate
guardian: guardian-generate
doc_type: modules
source_commit: eae82a6
updated: 2026-10-30
tags: [guardian/generate, doc/modules]
---

# Modul & Endpoint: Studio AI, Eksekusi Job & Media Library (Generate)

Dokumen ini memetakan seluruh modul antarmuka pengguna, komponen, hook, controller, endpoint API Fastify/BFF, modul internal package, worker latar belakang, dan model Prisma yang dimiliki maupun dikonsumsi oleh domain Studio AI, Eksekusi Job & Media Library (`guardian-generate`).

---

## Halaman

Daftar rute halaman Next.js yang menjadi kepemilikan penuh `guardian-generate`:

| Route | Entry File | View Komponen | Owner | Konsumen | Deskripsi |
|---|---|---|---|---|---|
| `/app` | `apps/web/app/app/page.tsx:1-5` | `AppIndexPage` (`apps/web/app/app/page.tsx:1-5`) | generate | - | Halaman pengarah utama area aplikasi pengguna terautentikasi |
| `/app/generate` | `apps/web/app/app/generate/page.tsx:1-35` | `GeneratePageView` (`apps/web/views/app/generate/generate-view.tsx:1-1`) / `GenerateStudio` (`apps/web/views/app/generate/components/generate-studio.tsx:1-600`) | generate | billing | Studio kreasi AI visual (T2I, I2I, video, inpaint, magic prompt) |
| `/app/library` | `apps/web/app/app/library/page.tsx:1-17` | `LibraryPageView` (`apps/web/views/app/library/library-view.tsx:1-1`) / `LibraryView` (`apps/web/views/app/library/components/library-view.tsx:1-450`) | generate | - | Galeri perpustakaan media gabungan generasi & unggahan dengan paginasi server-side |
| `/jobs/[id]` | `apps/web/app/jobs/[id]/page.tsx:1-25` | `JobPageView` (`apps/web/views/jobs/components/job-client.tsx:1-123`) | generate | - | Halaman mandiri pemantauan status pekerjaan dan tampilan hasil kreasi |
| `/admin/models` | `apps/web/app/admin/models/page.tsx:1-30` | `AdminModelsView` (`apps/web/views/admin/models/admin-models-view.tsx:1-30`) | generate | - | Halaman admin konfigurasi katalog model AI, biaya koin, dan model default |
| `/admin/jobs` | `apps/web/app/admin/jobs/page.tsx:1-25` | `AdminJobsPageView` (`apps/web/views/admin/jobs/components/jobs-list.tsx:1-350`) | generate | - | Halaman antrean pemantauan seluruh pekerjaan inferensi AI sistem |
| `/admin/jobs/[id]` | `apps/web/app/admin/jobs/[id]/page.tsx:1-25` | `AdminJobDetail` (`apps/web/views/admin/jobs/components/job-detail.tsx:1-88`) | generate | - | Lembar rincian parameter, kunci storage, dan log teknis pekerjaan admin |

Bagian halaman yang dikonsumsi dari guardian lain:
- Section Cooldown pada `/admin/settings` (`apps/web/app/admin/settings/page.tsx:1-30` milik `order`): form input durasi jeda peredam `generate_cooldown_seconds` pada `apps/web/views/admin/settings/components/settings-form.tsx:28-45`.

Komponen antarmuka pendukung:
- `GenerateStudio`: Shell interaktif masukan prompt, opsi aspek rasio, opsi video, pemilihan model accordion, dan kanvas preview (`apps/web/views/app/generate/components/generate-studio.tsx:1-600`).
- `GenerateSkeleton`: Animasi gelombang denyut dan progress bar saat pengerjaan inferensi berlangsung (`apps/web/views/app/generate/components/generate-skeleton.tsx:1-240`).
- `StudioSkeleton`: Kerangka skeleton penampung saat initial render (`apps/web/views/app/generate/components/studio-skeleton.tsx:1-17`).
- `GenerateResultModal`: Dialog pop-up hasil kreasi gambar/video selesai (`apps/web/views/app/generate/components/generate-result-modal.tsx:1-350`).
- `GenerateLibraryModal`: Laci drawer pemilihan aset media referensi langsung di studio (`apps/web/views/app/generate/components/generate-library-modal.tsx:1-480`).
- `GenerateAspectMenu`: Dropdown pemilihan 5 aspek rasio kanonik (`apps/web/views/app/generate/components/generate-aspect-menu.tsx:1-65`).
- `GenerateVideoMenu`: Menu pemilihan durasi (6s, 10s, 15s) dan resolusi video (480p, 720p, 1080p) (`apps/web/views/app/generate/components/generate-video-menu.tsx:1-65`).
- `LibraryView`: Grid galeri media dengan badge model, durasi, dan paginasi server-side (`apps/web/views/app/library/components/library-view.tsx:1-450`).
- `MediaDetailModal`: Dialog inspeksi metadata media, tombol unduh privat, tombol 4x upscale, inpaint, dan hapus (`apps/web/views/app/library/components/media-detail-modal.tsx:1-650`).
- `InpaintEditorModal`: Modal interaktif kanvas kuas masking inpainting citra (`apps/web/views/app/library/components/inpaint/inpaint-editor-modal.tsx:1-320`).
- `MaskCanvas`: Komponen kanvas HTML5 pembuatan layer biner mask transparan (`apps/web/views/app/library/components/inpaint/mask-canvas.tsx:1-250`).
- `ImageCompareSlider`: Slider komparasi visual sebelum vs sesudah transformasi resolusi (`apps/web/views/app/library/components/image-compare-slider.tsx:1-140`).
- `ModelCatalogTable`: Tabel konfigurasi model AI admin (`apps/web/views/admin/models/components/model-catalog-table.tsx:1-250`).
- `ModelDefaultsForm`: Formulir penetapan model AI default per mode (`apps/web/views/admin/models/components/model-defaults-form.tsx:1-180`).
- `JobsList`: Tabel antrean pekerjaan inferensi admin dengan aksi cepat "Promote to Showcase" (`apps/web/views/admin/jobs/components/jobs-list.tsx:1-619`).
- `JobDetail`: Rincian teknis pekerjaan dan unduhan berkas tugas admin (`apps/web/views/admin/jobs/components/job-detail.tsx:1-88`).

---

## Hook & Controller

Controller logika di sisi klien sesuai arsitektur ADR 0013:

- `useGenerateStudio` (`apps/web/hooks/use-generate-studio.ts:1-1472`):
  - Mengelola formulir masukan prompt, pemilihan rasio kanonik, durasi video, model AI, dan switch Spicy Mode.
  - Membaca parameter URL `jobId` via `useSearchParams` untuk aktivasi instan tracking pengerjaan (RCA 20261005).
  - Mengonsumsi payload auto-fill `satulabs:pending_remix` via `consumePendingRemix` (`apps/web/hooks/use-generate-studio.ts:721-742`) untuk mengisi formulir studio secara instan dari etalase showcase tanpa memicu auto-submit.
  - Melakukan submit pekerjaan ke `/api/jobs` dan membuka koneksi SSE `/api/generate/:id/events`.
  - Mengelola hitung mundur timer cooldown lokal sesuai `nextGenerateAt`.
  - Mengeksekusi invalidasi query ganda (`queryKeys.generatedJobs()`, `queryKeys.library()`, `queryKeys.wallet()`) saat job sukses (RCA 20261006).
- `useLibrary` (`apps/web/hooks/use-library.ts:1-447`):
  - Mengambil daftar aset galeri dari `/api/customer/library` dengan paginasi server-side default 20 item/halaman.
  - Mengonfigurasi `staleTime: 10_000` (10 detik) dan `refetchOnMount: true` untuk pencegahan data usang (RCA 20261006).
  - Mengelola filter jenis media (`all`, `images`, `videos`, `uploads`), urutan sortir, pencarian string `q`, dan multi-select item.
- `useImageViewer` (`apps/web/hooks/use-image-viewer.ts:1-150`):
  - Mengontrol zoom, pan, rotasi, dan pratinjau layar penuh gambar hasil kreasi.
- `MediaDetailModal` Controller (`apps/web/views/app/library/components/media-detail-modal.tsx:1-650`):
  - Memicu pembuatan pekerjaan 4x Upscale (`POST /api/generate` dengan `modelId: "image-upscale"`).
  - Menginvalidasi query cache seketika dan melakukan redirect teridentifikasi `router.push('/app/generate?jobId=' + newJobId)`.
- `InpaintEditorModal` Controller (`apps/web/views/app/library/components/inpaint/inpaint-editor-modal.tsx:1-320`):
  - Mengelola interaksi kuas gambar (*brush size*, *undo*, *clear mask*) dan memicu `POST /api/generate/inpaint`.
- `JobClient` Controller (`apps/web/views/jobs/components/job-client.tsx:1-123`):
  - Mengelola fallback polling berkala (interval 1.5 detik) hingga pekerjaan berstatus terminal pada rute `/jobs/[id]`.

---

## Endpoint (owner)

Seluruh endpoint backend Fastify dan BFF Next.js yang dimiliki secara mutlak oleh `guardian-generate`:

| Method | Endpoint (BFF / Frontend) | Endpoint (Backend Fastify) | Handler / Service | Konsumen | Deskripsi |
|---|---|---|---|---|---|
| `POST` | `/api/generate` | `/jobs` | `apps/api/src/routes/jobs.ts:320-365` | - | Submit pembuatan tugas inferensi AI standar (T2I/I2V/upscale) via HTTP 202 |
| `GET` | `/api/generate` | `/customer/generated-lists` | `apps/api/src/routes/jobs.ts:367-372` | - | Mengambil daftar tugas inferensi terbaru milik pengguna |
| `POST` | `/api/jobs` | `/jobs` | `apps/api/src/routes/jobs.ts:320-365` | - | Alias submit pembuatan tugas inferensi AI |
| `GET` | `/api/jobs` | `/customer/generated-lists` | `apps/api/src/routes/jobs.ts:367-372` | - | Alias daftar tugas inferensi terbaru pengguna |
| `GET` | `/api/generate/:id` | `/customer/generated/:jobId` | `apps/api/src/routes/jobs.ts:432-441` | billing | Mengambil status & metadata tugas spesifik (dikonsumsi modal rincian task billing) |
| `PATCH` | `/api/generate/:id` | `/customer/generated/:jobId` | `apps/api/src/routes/jobs.ts:443-475` | - | Memperbarui alias atau judul tugas inferensi pengguna |
| `GET` | `/api/jobs/:id` | `/customer/generated/:jobId` | `apps/api/src/routes/jobs.ts:432-441` | - | Alias pembacaan status dan rincian pekerjaan |
| `GET` | `/api/customer/generated/:id` | `/customer/generated/:jobId` | `apps/api/src/routes/jobs.ts:432-441` | - | Alias pembacaan status pekerjaan untuk klien seluler/eksternal |
| `PATCH` | `/api/customer/generated/:id` | `/customer/generated/:jobId` | `apps/api/src/routes/jobs.ts:443-475` | - | Alias pembaruan alias pekerjaan untuk klien seluler |
| `GET` | `/api/generate/:id/file` | `/customer/generated/:jobId/file` | `apps/api/src/routes/jobs.ts:477-526` | - | Mengalirkan berkas biner output media secara privat dengan header MIME inline |
| `GET` | `/api/jobs/:id/file` | `/customer/generated/:jobId/file` | `apps/api/src/routes/jobs.ts:477-526` | - | Alias streaming berkas biner output media |
| `GET` | `/api/generate/:id/events` | `/customer/generated/:jobId/events` | `apps/api/src/routes/jobs.ts:533-648` | - | Streaming SSE progres realtime pekerjaan (0–100%) dan hasil akhir |
| `GET` | `/api/jobs/:id/events` | `/customer/jobs/:jobId/events` | `apps/api/src/routes/jobs.ts:533-648` | - | Alias streaming SSE progres realtime pekerjaan |
| `GET` | `/api/library` | `/customer/library` | `apps/api/src/routes/jobs.ts:374-430` | - | Mengambil daftar galeri perpustakaan media dengan paginasi server-side |
| `GET` | `/api/customer/library` | `/customer/library` | `apps/api/src/routes/jobs.ts:374-430` | - | Alias daftar galeri media terpadu pengguna |
| `GET` | `/api/catalog/generate` | `/customer/models` | `apps/api/src/routes/jobs.ts:310-318` | home | Mengambil katalog model abstrak kanonik publik tanpa ekspos vendor upstream |
| `POST` | `/api/generate/siray/:modelSlug` | `/generate/siray/:modelSlug` | `apps/api/src/routes/jobs.ts:70-158` | - | Submit tugas generasi langsung adapter Siray |
| `POST` | `/api/generate/falai/:modelSlug` | `/generate/falai/:modelSlug` | `apps/api/src/routes/jobs.ts:160-190` | - | Submit tugas generasi langsung adapter Fal.ai |
| `POST` | `/api/generate/fal/:modelSlug` | `/generate/fal/:modelSlug` | `apps/api/src/routes/jobs.ts:161-190` | - | Alias submit tugas generasi Fal.ai |
| `POST` | `/api/generate/image-edit` | `/generate/image-edit` | `apps/api/src/routes/jobs.ts:192-265` | - | Submit pekerjaan edit gambar dan inpainting ber-mask |
| `POST` | `/api/generate/image-edit/:modelSlug` | `/generate/image-edit/:modelSlug` | `apps/api/src/routes/jobs.ts:193-265` | - | Submit pekerjaan edit gambar dengan slug model spesifik |
| `POST` | `/api/generate/inpaint` | `/generate/image-edit` | `apps/api/src/routes/jobs.ts:196-265` | - | Alias submit pekerjaan inpainting |
| `POST` | `/api/generate/inpaint/:modelSlug` | `/generate/image-edit/:modelSlug` | `apps/api/src/routes/jobs.ts:197-265` | - | Alias submit inpainting model spesifik |
| `POST` | `/api/generate/inpaint-qwen` | `/generate/image-edit` | `apps/api/src/routes/jobs.ts:194-265` | - | Submit inpainting adapter Qwen |
| `POST` | `/api/generate/inpaint-zit` | `/generate/image-edit` | `apps/api/src/routes/jobs.ts:195-265` | - | Submit inpainting adapter Zit |
| `POST` | `/api/generate/chat` | `/generate/chat` | `apps/api/src/routes/jobs.ts:268-272` | - | Eksekusi percakapan teks interaktif via engine Kelontong |
| `POST` | `/api/generate/magic-prompt` | `/generate/magic-prompt` | `apps/api/src/routes/jobs.ts:270-272` | - | Peningkatan kualitas visual teks prompt secara otomatis |
| `POST` | `/api/chat/magic-prompt` | `/chat/magic-prompt` | `apps/api/src/routes/jobs.ts:271-272` | - | Alias endpoint peningkatan teks prompt |
| `GET` | `/api/chat/sessions` | `/customer/chat/sessions` | `apps/api/src/routes/jobs.ts:273-284` | - | Mengambil daftar sesi percakapan chat milik pengguna |
| `POST` | `/api/customer-uploads` | `/customer/uploads` | `apps/api/src/routes/uploads.ts:132-174` | - | Menerima berkas gambar referensi pengguna (multipart, batas 5MB) |
| `GET` | `/api/customer-uploads` | `/customer/uploads` | `apps/api/src/routes/uploads.ts:176-188` | - | Mengambil daftar unggahan gambar aktif pengguna |
| `GET` | `/api/customer-uploads/:id` | `/customer/uploads/:id` | `apps/api/src/routes/uploads.ts:176-188` | - | Mengambil metadata satu unggahan berkas pengguna |
| `DELETE` | `/api/customer-uploads/:id` | `/customer/uploads/:id` | `apps/api/src/routes/uploads.ts:242-253` | - | Soft delete berkas unggahan gambar pengguna |
| `PATCH` | `/api/customer-uploads/:id` | `/customer/uploads/:id` | `apps/api/src/routes/uploads.ts:256-267` | - | Mengubah alias nama berkas unggahan pengguna |
| `GET` | `/api/customer-uploads/:id/file` | `/customer/uploads/:id/file` | `apps/api/src/routes/uploads.ts:190-240` | - | Mengalirkan berkas biner unggahan pengguna secara privat |
| `POST` | `/api/customer/uploads` | `/customer/uploads` | `apps/api/src/routes/uploads.ts:132-174` | - | Alias unggah berkas gambar pelanggan |
| `GET` | `/api/customer/uploads` | `/customer/uploads` | `apps/api/src/routes/uploads.ts:176-188` | - | Alias daftar berkas gambar pelanggan |
| `GET` | `/api/customer/uploads/:id` | `/customer/uploads/:id` | `apps/api/src/routes/uploads.ts:176-188` | - | Alias metadata berkas gambar pelanggan |
| `DELETE` | `/api/customer/uploads/:id` | `/customer/uploads/:id` | `apps/api/src/routes/uploads.ts:242-253` | - | Alias soft delete berkas pelanggan |
| `PATCH` | `/api/customer/uploads/:id` | `/customer/uploads/:id` | `apps/api/src/routes/uploads.ts:256-267` | - | Alias ubah alias berkas pelanggan |
| `GET` | `/api/customer/uploads/:id/file` | `/customer/uploads/:id/file` | `apps/api/src/routes/uploads.ts:190-240` | - | Alias streaming berkas biner gambar pelanggan |
| `GET` | `/api/customer-images` | `/customer/uploads` | `apps/api/src/routes/uploads.ts:176-188` | - | Alias kompatibilitas daftar gambar pelanggan |
| `GET` | `/api/customer-images/:id` | `/customer/uploads/:id` | `apps/api/src/routes/uploads.ts:176-188` | - | Alias kompatibilitas metadata gambar pelanggan |
| `DELETE` | `/api/customer-images/:id` | `/customer/uploads/:id` | `apps/api/src/routes/uploads.ts:242-253` | - | Alias kompatibilitas soft delete gambar pelanggan |
| `PATCH` | `/api/customer-images/:id` | `/customer/uploads/:id` | `apps/api/src/routes/uploads.ts:256-267` | - | Alias kompatibilitas ubah alias gambar |
| `GET` | `/api/customer-images/:id/file` | `/customer/uploads/:id/file` | `apps/api/src/routes/uploads.ts:190-240` | - | Alias kompatibilitas streaming biner gambar pelanggan |
| `GET` | `/api/admin/models` | `/admin/models` | `apps/api/src/routes/admin.ts:634-644` | - | Daftar seluruh model AI untuk administrator |
| `GET` | `/api/admin/models/:id` | `/admin/model/:id` | `apps/api/src/routes/admin.ts:683-687` | - | Mengambil detail konfigurasi satu model admin |
| `PATCH` | `/api/admin/models/:id` | `/admin/model/:id` | `apps/api/src/routes/admin.ts:683-687` | - | Mengubah pengaturan model AI oleh admin |
| `PUT` | `/api/admin/models/:id` | `/admin/model/:id` | `apps/api/src/routes/admin.ts:683-687` | - | Memperbarui seluruh konfigurasi model AI oleh admin |
| `GET` | `/api/admin/model/:id` | `/admin/model/:id` | `apps/api/src/routes/admin.ts:683-687` | - | Alias detail konfigurasi satu model admin |
| `PATCH` | `/api/admin/model/:id` | `/admin/model/:id` | `apps/api/src/routes/admin.ts:683-687` | - | Alias ubah pengaturan model admin |
| `PUT` | `/api/admin/model/:id` | `/admin/model/:id` | `apps/api/src/routes/admin.ts:683-687` | - | Alias pembaruan model admin |
| `GET` | `/api/admin/models/settings` | `/admin/models/settings` | `apps/api/src/routes/admin.ts:589-620` | - | Mengambil konfigurasi model default per mode inferensi |
| `PUT` | `/api/admin/models/settings` | `/admin/models/settings` | `apps/api/src/routes/admin.ts:622-632` | - | Memperbarui penetapan model default per mode inferensi |
| `GET` | `/api/admin/jobs` | `/admin/jobs` | `apps/api/src/routes/admin.ts:482-492` | - | Daftar seluruh pekerjaan inferensi AI sistem untuk admin |
| `GET` | `/api/admin/jobs/:id` | `/admin/jobs/:id` | `apps/api/src/routes/admin.ts:494-508` | - | Mengambil detail teknis mendalam satu pekerjaan admin |
| `GET` | `/api/admin/jobs/:id/file` | `/admin/jobs/:id/file` | `apps/api/src/routes/admin.ts:510-530` | - | Mengalirkan berkas biner output pekerjaan untuk inspeksi admin |
| `POST` | `/api/admin/jobs/:id/promote-showcase` | `/admin/jobs/:id/promote-showcase` | `apps/api/src/routes/showcase.ts:248-268` | home | Mempromosikan output pekerjaan inferensi yang berhasil ke etalase showcase publik |
| `GET` | `/api/admin/settings/generate_cooldown_seconds` | `/admin/settings/generate_cooldown_seconds` | `apps/api/src/routes/admin.ts:267-282` | order | Membaca durasi jeda peredam antargenerasi (dikonsumsi halaman `/admin/settings`) |
| `PUT` | `/api/admin/settings/generate_cooldown_seconds` | `/admin/settings/generate_cooldown_seconds` | `apps/api/src/routes/admin.ts:284-295` | order | Memperbarui durasi jeda peredam antargenerasi oleh admin |
| `POST` | `/admin/users/:id/cooldown/reset` | `/admin/users/:id/cooldown/reset` | `apps/api/src/routes/admin.ts:402-421` | - | Mereset masa tunggu cooldown seorang pengguna menjadi nol |
| `POST` | `/api/admin/uploads` | `/admin/uploads` | `apps/api/src/routes/uploads.ts:271-300` | - | Unggah berkas media oleh operator administrator |
| `GET` | `/api/admin/uploads` | `/admin/uploads` | `apps/api/src/routes/uploads.ts:302-314` | - | Daftar seluruh berkas unggahan aset administratif |
| `GET` | `/api/admin/uploads/:id` | `/admin/uploads/:id` | `apps/api/src/routes/uploads.ts:302-314` | - | Metadata berkas unggahan admin |
| `DELETE` | `/api/admin/uploads/:id` | `/admin/uploads/:id` | `apps/api/src/routes/uploads.ts:336-347` | - | Soft delete berkas unggahan admin |
| `PATCH` | `/api/admin/uploads/:id` | `/admin/uploads/:id` | `apps/api/src/routes/uploads.ts:350-361` | - | Mengubah alias nama berkas unggahan admin |
| `GET` | `/api/admin/uploads/:id/file` | `/admin/uploads/:id/file` | `apps/api/src/routes/uploads.ts:316-334` | - | Mengalirkan berkas biner unggahan admin secara privat |
| `POST` | `/api/admin/uploads/sync` | `/admin/uploads/sync` | `apps/api/src/routes/uploads.ts:365-375` | - | Sinkronisasi rekaman berkas storage dengan basis data admin |

---

## Endpoint yang Dikonsumsi (owner lain)

Daftar endpoint milik guardian lain yang dibutuhkan oleh alur domain `generate`:

- `GET /api/wallet` (`/customer/coin`) milik `guardian-billing` (`apps/api/src/routes/wallet.ts:122-128`): Dibaca oleh `useGenerateStudio:25-35` untuk memeriksa saldo pengguna sebelum mengizinkan submit.
- `GET /api/me` (`/customer/me`) milik `guardian-auth` (`apps/api/src/routes/auth.ts:429-440`): Dibaca oleh `useGenerateStudio:27` dan `JobClient:43` untuk memeriksa preferensi `spicyModeEnabled`.

> [!NOTE] Ketiadaan Relasi Langsung dengan Saluran Bantuan Pelanggan (/app/support)
> Modul inferensi studio dan antrean job BullMQ `generate` tidak memiliki dependensi maupun relasi langsung dengan modul formulir pengaduan `/app/support` (`POST /customer/support`). Penyertaan ID Job oleh pelanggan pada formulir bantuan diproses secara manual oleh staf admin melalui panel `/admin/jobs/:id` tanpa memicu kueri riwayat job otomatis maupun mutasi status pengerjaan AI.

---

## BE-only

Fungsi internal backend, worker, dan rute backend tanpa ekspos langsung dari antarmuka peramban klien:

- `/admin/model/:provider/list` (`apps/api/src/routes/admin.ts:646`): Rute backend Fastify `GET /admin/model/:provider/list` untuk menampilkan daftar model per provider upstream bagi administrator.
- `/admin/model/:modelCatalogId` (`apps/api/src/routes/admin.ts:683-684`): Rute backend Fastify `PATCH`/`PUT /admin/model/:modelCatalogId` untuk pembaruan konfigurasi model katalog spesifik.
- `/admin/models/:modelCatalogId` (`apps/api/src/routes/admin.ts:685-686`): Rute alias backend Fastify `PATCH`/`PUT /admin/models/:modelCatalogId` untuk pembaruan konfigurasi model katalog spesifik.
- `/generate/siray/:slug` (`apps/api/src/routes/jobs.ts:188` & `apps/api/src/jobs/siray-generate.ts:4-44`): Rute internal pemetaan slug provider Siray termasuk `seedream-5.0-pro-i2i-spicy` (memetakan ke upstream `bytedance/seedream-5.0-pro-i2i-spicy` mode `i2i` Spicy).
- `/chat/completions` (`apps/api/src/routes/jobs.ts:269`): Rute backend `POST /chat/completions` antarmuka chat kompatibel API pihak ketiga (`handleChatGenerate`).
- `/customer/chat/sessions/:sessionId` (`apps/api/src/routes/jobs.ts:286-305`): Rute backend `GET` dan `DELETE /customer/chat/sessions/:sessionId` pengelolaan sesi obrolan teks pengguna (`getChatSessionForUser`, `deleteChatSessionForUser`).
- `/generate/inpaint` (`apps/api/src/routes/jobs.ts:196`): Rute backend `POST /generate/inpaint` untuk inferensi image inpainting/edit (`handleInpaintGenerate`).
- `/generate/inpaint/:modelSlug` (`apps/api/src/routes/jobs.ts:197`): Rute backend `POST /generate/inpaint/:modelSlug` untuk inferensi inpaint spesifik model slug (`handleInpaintGenerate`).
- `/generate/inpaint-qwen` (`apps/api/src/routes/jobs.ts:194`): Rute backend `POST /generate/inpaint-qwen` untuk inferensi inpaint model visual Qwen (`handleInpaintGenerate`).
- `/generate/inpaint-zit` (`apps/api/src/routes/jobs.ts:195`): Rute backend `POST /generate/inpaint-zit` untuk inferensi inpaint model ZIT (`handleInpaintGenerate`).
- `submitJob` (`apps/api/src/jobs/service.ts:13-162`): Orkestrator backend penerima pembuatan pekerjaan yang menjalankan validasi idempotensi, proteksi cooldown, lock dompet, pembuatan entri `Job` queued, dan hold kredit koin.
- `listCustomerLibrary` (`apps/api/src/jobs/service.ts:258-450`): Kueri gabungan data `Job` dan `Upload` dengan pemilahan Spicy Mode, paginasi limit/offset, dan filter pencarian fleksibel.
- `processGenerateJob` (`apps/worker/src/process-job.ts:116-415`): Runner worker BullMQ utama yang mengeksekusi inferensi provider, optimasi bita citra, capture kredit saat sukses, atau release kredit saat gagal.
- `resolveInputImages` (`apps/worker/src/resolve-inputs.ts:1-120`): Resolver bita gambar input referensi dari Object Storage internal sebelum dipasok ke endpoint vendor pihak ketiga.
- `classifyJobFailure` (`apps/worker/src/failure-source.ts:1-90`): Pengklasifikasi terstruktur penyebab kegagalan tugas (`provider`, `storage`, atau `app`).
- `cleanExpiredAssets` (`apps/worker/src/retention.ts:1-120`): Rutinitas pembersihan otomatis berkas media privat yang telah melampaui batas retensi 14 hari.

---

## Modul Backend/Worker/Package

Package dan layanan modular penyusun domain `generate`:

- `apps/worker` (`apps/worker/src/index.ts:1-120`): Layanan eksekutor pengerjaan antrean BullMQ independen.
- `packages/providers-siray` (`packages/providers-siray/src/siray.ts:1-250`): Adapter integrasi ke penyedia inferensi AI Siray.
- `packages/providers-fal` (`packages/providers-fal/src/fal.ts:1-250`): Adapter integrasi ke penyedia inferensi AI Fal.ai.
- `packages/storage` (`packages/storage/src/s3-compatible.ts:1-120`): Driver abstraksi penyimpanan berbasis S3/R2/MinIO.
- `apps/api/src/chat` (`apps/api/src/chat/magic-prompt.ts:1-73`, `apps/api/src/chat/kelontong.ts:1-90`): Engine pemrosesan prompt visual dan chat.
- `apps/web/lib/aspect-ratio.ts` (`apps/web/lib/aspect-ratio.ts:1-83`): Kamus kanonik rasio aspek dan dimensi citra sistem.
- `apps/web/lib/studio-config.ts` (`apps/web/lib/studio-config.ts:1-88`): Pengelola konfigurasi persisten studio dan penanganan payload auto-fill `satulabs:pending_remix` dengan masa berlaku TTL 30 menit serta konsumsi read-once.

---

## Data (Prisma model)

Struktur data relasional yang dikelola secara langsung:

- Model `Job` (`prisma/schema.prisma:179-212`): Rekaman siklus hidup tugas inferensi AI pengguna.
- Model `JobAsset` (`prisma/schema.prisma:214-232`): Rekaman metadata aset output biner dengan batas retensi 14 hari.
- Model `Upload` (`prisma/schema.prisma:331-352`): Rekaman berkas unggahan gambar pengguna dan admin.
- Model `ModelCatalog` (`prisma/schema.prisma:301-315`): Katalog konfigurasi model AI, provider, dan matriks biaya poin.
- Model `ChatSession` & `ChatMessage` (`prisma/schema.prisma:415-436`): Entitas sesi percakapan chat dan riwayat pesan AI.
