---
feature: generate
guardian: guardian-generate
doc_type: rca-pitfalls
source_commit: 017a00d
updated: 2026-11-07
tags: [guardian/generate, doc/rca-pitfalls]
---

> [!WARNING] Diekstrak dari commit 443d46f. Perubahan generate/library yang belum di-commit di main saat 2026-10-26 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Analisis Akar Masalah (RCA) & Jebakan Umum: Studio AI, Eksekusi Job & Media Library (Generate)

Dokumen ini mendokumentasikan jebakan umum (*known pitfalls*) teknis yang sering terjadi dalam pengembangan fitur Studio AI, eksekusi pekerjaan inferensi, dan galeri perpustakaan media, menyajikan riwayat insiden akar masalah (*Root Cause Analysis*) yang pernah terjadi beserta solusinya, serta memuat panduan langkah telusur (*playbook*) investigasi sistematis saat terjadi anomali pada `guardian-generate`.

---

## Known Pitfalls

Kumpulan kesalahan teknis dan celah arsitektur yang sering muncul:

### 1. Navigasi Aksi Asinkron Tanpa Menyertakan Parameter `jobId` di URL
- **Gejala**: Ketika pengguna memicu pekerjaan asinkron dari luar studio (misalnya tombol "Mulai Upscale" dari modal detail di `/app/library`), pengguna diarahkan ke `/app/generate` namun studio menampilkan kanvas kosong tanpa animasi skeleton live progress.
- **Penyebab**: Handler navigasi hanya memanggil `router.push("/app/generate")` tanpa menambahkan query parameter identitas pekerjaan (`?jobId=${jobId}`). Akibatnya, `useGenerateStudio` menginisialisasi `activeJobId` dengan nilai `null` dan bergantung pada stale cache lokal sebelum network request selesai.
- **Pencegahan**: Selalu patuhi aturan kemudi `.gemini/steering/ASYNC_JOB_TRACKING.md:1-17`. Navigasi wajib menyertakan parameter `jobId` (`router.push('/app/generate?jobId=' + encodeURIComponent(jobId))`) dan bungkus `useSearchParams()` di dalam `<Suspense>` boundary (`apps/web/app/app/generate/page.tsx:1-35`).

### 2. Cache React Query Terlalu Agresif Menyembunyikan Hasil Generasi / Upscale di Galeri
- **Gejala**: Pekerjaan inferensi atau 4x upscale selesai dengan status `succeeded`, berkas tersimpan di storage, namun saat pengguna membuka `/app/library`, aset baru tidak muncul di daftar galeri.
- **Penyebab**: Hook `useGenerateStudio` lupa menginvalidasi query `queryKeys.library()` saat transisi status ke `succeeded`, sementara hook `useLibrary` menggunakan `staleTime` yang terlalu panjang dengan `refetchOnMount: false`. Selain itu, filter pencarian backend sebelumnya hanya mencocokkan teks prompt (yang kosong pada upscale).
- **Pencegahan**: Hook `useGenerateStudio` wajib menginvalidasi `queryKeys.library()` secara eksplisit saat status berganti ke `succeeded` (`apps/web/hooks/use-generate-studio.ts:380-410`). Hook `useLibrary` wajib memakai `staleTime: 10_000` (10 detik) dan `refetchOnMount: true` (`apps/web/hooks/use-library.ts:80-120`). Backend `listCustomerLibrary` wajib mencocokkan kata kunci "upscale" pada item tanpa prompt (`apps/api/src/jobs/service.ts:370-420`).

### 3. Kebocoran Nama Model Upstream / Vendor Provider ke Browser
- **Gejala**: Inspeksi jaringan (*Network tab*) atau respons API browser menampilkan string nama vendor mentah seperti `openai/gpt-image-2-t2i`, `bytedance/seedance-2.5-i2v`, atau `fal-ai/flux-lora/inpainting`.
- **Penyebab**: Pengembang mengembalikan baris mentah `ModelCatalog` langsung ke respons JSON peramban tanpa menyaringnya melalui penerjemah model abstrak.
- **Pencegahan**: Penegakan aturan mutlak `AGENTS.md:104`. Seluruh endpoint yang diakses klien publik (`GET /customer/models`, `GET /customer/generated-lists`, `GET /customer/library`) wajib mengonversi identifier mentah menjadi identifier abstrak kanonik (`t2i-standard`, `t2i-spicy`, `video-standard`, `video-spicy`, `image-upscale`, `image-inpaint`) via fungsi `toOpaqueModelId` (`apps/api/src/jobs/catalog.ts:111-132`, `apps/api/src/jobs/catalog.ts:220-265`).

### 4. Distorsi Rasio Aspek Citra Akibat Fallback Diam-Diam ke 1:1
- **Gejala**: Pengguna memilih rasio vertikal `9:16` atau horizontal `16:9`, namun output gambar yang dihasilkan berbentuk bujur sangkar 1:1 (1024x1024).
- **Penyebab**: Adapter penyedia inferensi pihak ketiga mengabaikan parameter aspek kanonik sistem atau gagal memetakan enum dimensi spesifik provider sehingga provider menggunakan default 1024x1024.
- **Pencegahan**: Penegakan aturan mutlak `AGENTS.md:105`. Setiap adapter provider di `packages/providers-*` wajib mengonsumsi kamus kanonik sistem (`apps/web/lib/aspect-ratio.ts:13-83`, `apps/worker/src/aspect-ratio.ts:1-48`) dan memetakan rasio ke format payload model vendor (misal enum string, objek width/height, atau resolusi target) tanpa pernah melakukan fallback ke 1:1.

### 5. Penerapan Cooldown yang Keliru pada Pekerjaan Inferensi Gagal
- **Gejala**: Pengerjaan AI gagal karena provider timeout atau kuota habis, kredit poin dikembalikan, namun pengguna mendapati tombol generate terkunci dengan timer cooldown.
- **Penyebab**: Pengembang memperbarui kolom `user.nextGenerateAt` di blok finalisasi umum tanpa memeriksa status akhir pekerjaan.
- **Pencegahan**: Durasi cooldown hanya boleh dihitung dan diterapkan jika status akhir pekerjaan adalah `succeeded`. Fungsi `failGenerateJob` hanya memperbarui status tabel `Job` ke `failed` dan secara tegas **tidak pernah memperbarui** kolom `nextGenerateAt` pada tabel `User` (`apps/worker/src/store.ts:135-141`, `apps/worker/src/process-job.ts:425-445`).

### 6. Zombie Server-Sent Events (SSE) Connection & Kebocoran Memori Redis Multiplexer
- **Gejala**: Penggunaan memori server Fastify dan jumlah sambungan aktif Redis terus membengkak seiring bertambahnya request generasi.
- **Penyebab**: Klien menutup tab browser atau berpindah halaman di tengah streaming tanpa handler socket close yang membersihkan langganan channel Redis.
- **Pencegahan**: Handler SSE Fastify wajib mendengarkan event socket close `req.raw.on("close")` dan memanggil fungsi pembersihan (*cleanup*) untuk membatalkan pendaftaran subscriber Redis, serta mengirim denyut jantung ping `:ping\n\n` setiap 15 detik untuk mendeteksi putusnya sambungan klien mati (*dead sockets*) (`apps/api/src/routes/jobs.ts:634-645`).

### 7. Batas Timeout Inferensi Pendek (90s) & Misklasifikasi Error Moderasi OpenAI
- **Gejala**: Inferensi gambar gagal dengan status `failed` (`W003` / `W004`), poin pelanggan dibebaskan 100%, namun gambar selesai di dashboard upstream Siray 30 detik kemudian, atau prompt terblokir moderasi OpenAI namun dikira kerusakan internal provider (`W004`).
- **Penyebab**: Batas timeout `DEFAULT_IMAGE_TIMEOUT_MS` terlalu singkat (90 detik) untuk antrean GPU yang padat, serta fungsi `isPolicyFailCode` hanya membaca `data.fail_code` dan mengabaikan `data.fail_reason` dari Siray yang memuat `moderation_blocked` / `safety_violations`.
- **Pencegahan**: Timeout inferensi gambar dinaikkan ke 300 detik (5 menit) dengan algoritma *Adaptive Backoff Polling* (3s $\to$ 6s $\to$ 12s) untuk efisiensi beban request sebesar 65% (`apps/worker/src/process-job.ts:38-52`). Deteksi moderasi wajib mengevaluasi `fail_reason` dan memetakannya ke `W002` (`JobErrorCodes.PROVIDER_POLICY`) (`packages/providers-siray/src/map.ts:24-38`). UI studio wajib menampilkan telemetri elapsed timer dan jaminan saldo aman jika proses melebihi 60 detik (`apps/web/views/app/generate/components/generate-skeleton.tsx`).

### 7. Race Condition Penahanan Poin Konkuren / Double Submit
- **Gejala**: Pengguna dengan saldo koin pas-pasan mengklik tombol submit dua kali dalam hitungan milidetik, menyebabkan dua pekerjaan terbuat dan saldo koin menjadi minus.
- **Penyebab**: Pemeriksaan kecukupan saldo dan penahanan poin dilakukan di luar transaksi terkunci.
- **Pencegahan**: Submit pekerjaan wajib dieksekusi di dalam transaksi Prisma serial yang diawali dengan *pessimistic row locking* `SELECT "userId" FROM "Wallet" WHERE "userId" = ... FOR UPDATE` dan diverifikasi terhadap constraint unik `@@unique([userId, idempotencyKey])` (`apps/api/src/jobs/service.ts:84-113`, `prisma/schema.prisma:205`).

### 8. Penimpaan Dimensi Rasio Aspek di Bawah Ambang Batas Minimum Upstream (ByteDance Seedream) & Misklasifikasi False W002
- **Gejala**: Pengguna spicy mode memilih rasio `9:16` (Vertical), job inferensi gagal dan menampilkan pesan false policy violation `W002` ("Maaf, prompt Anda belum dapat diproses karena mengandung konsep atau kata yang tidak sesuai dengan pedoman keamanan...").
- **Penyebab**: Frontend mengirimkan parameter dimensi eksplisit `size: "576x1024"` (luas 589.824 px < batas minimum ByteDance 921.600 px) yang menimpa mapping resolusi aman `SEEDREAM_SIZE_BY_ASPECT["9:16"] = "800x1424"`. Upstream ByteDance menolak dengan `fail_code: "InvalidParameter"` yang secara keliru dipetakan oleh `isPolicyFailCode` menjadi `PROVIDER_POLICY` (`W002`).
- **Pencegahan & Solusi Permanen**: Insiden telah dituntaskan secara permanen melalui resolusi `TASK-20261026-SEEDREAM-SIZE-POLICY-FIX`:
  1. Penegakan resolusi aman Seedream ($\ge 921.600$ piksel: `800x1424` untuk `9:16`, `1424x800` untuk `16:9`, `832x1248` untuk `2:3`, dsb.) via whitelist `SEEDREAM_ALLOWED_SIZES` dan fungsi `resolveSeedreamSize` (`packages/providers-siray/src/siray.ts:225-299, 463`).
  2. Reklasifikasi error upstream `fail_code: "InvalidParameter"` dari `W002` ke `W004` (`JobErrorCodes.PROVIDER_ERROR`) dengan menghapus string `"invalidparameter"` dari `isPolicyFailCode` (`packages/providers-siray/src/map.ts:24-36`), membebaskan pengguna dari tuduhan false censorship.
  3. Eliminasi pengiriman properti `size` mentah dari controller submit hook frontend (`apps/web/hooks/use-generate-studio.ts:930-934`), menyerahkan penentuan dimensi optimal sepenuhnya ke provider adapter sesuai ADR 0013. Tautan referensi: `[[docs/rca/RCA-2026-10-26-spicy-size-w002-misclassification.md]]`.

---

## Riwayat RCA

Dokumen analisis akar masalah mendalam yang relevan dengan domain Studio AI, Eksekusi Job & Media Library:

1. **[RCA: Bug Progress Tracking Image Upscale Tidak Muncul di `/app/generate`](../../rca/RCA_20261005_UPSCALE_IMAGE_TRACKING.md)**:
   - **Tanggal**: 5 Oktober 2026 · **Severity**: Medium (UX / Realtime Feedback Inconsistency).
   - **Akar Masalah**: Pemicuan upscale dari modal galeri media mengarahkan pengguna ke `/app/generate` tanpa menyertakan `jobId` di URL navigasi, cache React Query `["generated-jobs"]` mengembalikan snapshot lama (stale cache 5 menit), dan `useGenerateStudio` tidak sinkron dengan initial routing state.
   - **Solusi Terpasang**: Penambahan parameter routing `router.push('/app/generate?jobId=' + encodeURIComponent(newJobId))`, pembungkusan Suspense boundary pada `page.tsx`, deteksi instan `urlJobId` pada mount awal `useGenerateStudio`, serta invalidasi cache lokal seketika saat submit berhasil (`apps/web/hooks/use-generate-studio.ts:100-140`).
2. **[RCA: Hasil Image Upscale Tidak Muncul pada Halaman Library (`/app/library`)](../../rca/rca-upscale-library-visibility.md)**:
   - **Tanggal**: 6 Oktober 2026 · **Severity**: Medium (Data Consistency & Real-time UI Visibility).
   - **Akar Masalah**: Hook `useGenerateStudio` tidak menginvalidasi query `queryKeys.library()` saat status job berganti ke `succeeded`, hook `useLibrary` mengonfigurasi cache agresif 5 menit tanpa `refetchOnMount`, dan filter pencarian backend `listCustomerLibrary` mengeliminasi item upscale karena nilai prompt kosong.
   - **Solusi Terpasang**: Penambahan invalidasi `queryKeys.library()` otomatis pada SSE message listener `useGenerateStudio`, pembaruan kebijakan cache `useLibrary` menjadi `staleTime: 10_000` dan `refetchOnMount: true`, serta penambahan pencocokan `model_id` dan deteksi keyword "upscale" pada filter pencarian backend (`apps/api/src/jobs/service.ts:370-420`, `apps/web/hooks/use-library.ts:80-120`).
3. **[RCA: Pengungkapan Galat Teknis Basis Data ke Klien Publik](../../rca/rca-database-error-disclosure.md)**:
   - **Tanggal**: 2026 · **Severity**: High (Security & Information Disclosure).
   - **Akar Masalah**: Blok penanganan kesalahan backend melempar detail mentah pesan galat PostgreSQL/Prisma langsung ke peramban.
   - **Solusi Terpasang**: Sanitasi pesan galat terpusat via `sendError` Fastify, konversi ke kode kesalahan terstandarisasi (`E001`, `E002`, `B001`), dan penyembunyian stack trace teknis pada lingkungan produksi.
4. **[[docs/rca/RCA-2026-10-26-spicy-size-w002-misclassification.md|RCA: Misklasifikasi Resolusi Gambar Bytedance Seedream 5.0 Pro (InvalidParameter) Menjadi False Policy Violation (W002)]]** ([Tautan Langsung](../../rca/RCA-2026-10-26-spicy-size-w002-misclassification.md)):
   - **Tanggal**: 2026-10-26 · **Status**: **Terselesaikan (Resolved)** via `TASK-20261026-SEEDREAM-SIZE-POLICY-FIX` · **Severity**: High (False Censorship / Prompt Policy Misclassification).
   - **Tautan**: `[[docs/rca/RCA-2026-10-26-spicy-size-w002-misclassification.md]]`
   - **Akar Masalah**: Dimensi `576x1024` (< 921.600 px) menimpa `SEEDREAM_SIZE_BY_ASPECT` dan `isPolicyFailCode` salah mengelompokkan `InvalidParameter` ke `W002`.
   - **Solusi Terpasang**: Hapus `invalidparameter` dari filter policy Siray sehingga diklasifikasikan ke `W004` (`packages/providers-siray/src/map.ts:24-36`), tegakkan resolusi aman ByteDance $\ge 921.600$ px via `resolveSeedreamSize` (`packages/providers-siray/src/siray.ts:225-299, 463`), dan eliminasi pengiriman dimensi mentah dari hook frontend (`apps/web/hooks/use-generate-studio.ts:930-934`). Uji regresi tervalidasi 100% pada `packages/providers-siray/src/map.test.ts:28-37` dan `packages/providers-siray/src/siray.test.ts:192-305`.

---

## Playbook Telusur

Panduan empat langkah investigasi sistematis saat menerima laporan bahwa "fitur generate gambar/video tidak berfungsi", "progress macet", atau "hasil tidak muncul":

```mermaid
flowchart TD
  Start(["Laporan Masalah Generate / Library"]) --> Step1["Langkah 1: Telusur Basis Data (Job, JobAsset, LedgerEntry)"]
  Step1 --> Step2["Langkah 2: Telusur Antrean BullMQ & Log Worker"]
  Step2 --> Step3["Langkah 3: Telusur Koneksi SSE & Redis Pub/Sub"]
  Step3 --> Step4["Langkah 4: Telusur Cache Frontend & Parameter Navigasi"]
  Step4 --> End(["Kesimpulan & Tindakan Perbaikan"])
```

### Langkah 1: Telusur Basis Data (Job, JobAsset, LedgerEntry)
1. Periksa rekaman tabel `Job` berdasarkan `jobId` atau `userId`:
   - `SELECT id, "userId", mode, status, cost, "modelId", "providerId", "progressPct", "errorCode", "createdAt", "finishedAt", "nextGenerateAt" FROM "Job" WHERE id = $jobId;`
2. Evaluasi status pekerjaan:
   - Jika status masih `queued`: periksa apakah antrean BullMQ macet atau pekerja worker sedang tidak aktif.
   - Jika status `running`: periksa kolom `startedAt` dan `progressPct`. Jika melebihi batas waktu (misal > 5 menit), periksa log worker.
   - Jika status `failed`: periksa kolom `errorCode` dan note kegagalan (`formatFailureNote`).
   - Jika status `succeeded`: periksa apakah entri `JobAsset` terkait sudah terbuat: `SELECT * FROM "JobAsset" WHERE "jobId" = $jobId;`.
3. Verifikasi konsistensi buku besar koin:
   - `SELECT id, type, status, amount, "idempotencyKey" FROM "LedgerEntry" WHERE "jobId" = $jobId;`
   - Pastikan entri `hold` telah bertransisi menjadi `void` dan terdapat entri `capture` (jika sukses) atau `release` (jika gagal).

### Langkah 2: Telusur Antrean BullMQ & Log Worker Eksekutor
1. Periksa kesehatan layanan antrean BullMQ:
   - Masuk ke terminal dan periksa proses worker: `apps/worker/src/index.ts`.
   - Periksa metrik antrean Redis: pastikan antrean `generate` tidak mengalami penumpukan pekerjaan tertunda (*waiting jobs spike*).
2. Periksa log klasifikasi kesalahan worker:
   - Cari log bertanda `[processGenerateJob]` atau `classifyJobFailure` (`apps/worker/src/failure-source.ts:1-90`).
   - Identifikasi apakah kesalahan berasal dari penyedia pihak ketiga (`source: "provider"` seperti Siray/Fal rate limit atau timeout), masalah storage (`source: "storage"` saat upload berkas WebP ke S3), atau galat aplikasi internal (`source: "app"`).

### Langkah 3: Telusur Koneksi SSE & Redis Pub/Sub
1. Uji koneksi streaming Server-Sent Events secara langsung menggunakan `curl`:
   - `curl -N -H "Cookie: <session_cookie>" http://localhost:5000/customer/generated/<jobId>/events`
2. Amati apakah stream mengalirkan header SSE standar:
   - `Content-Type: text/event-stream`
   - `Cache-Control: no-cache, no-transform`
3. Periksa denyut jantung ping berkala:
   - Pastikan server mengirimkan `:ping\n\n` setiap 15 detik (`apps/api/src/routes/jobs.ts:634-644`).
4. Periksa apakah channel Redis `job-events:<jobId>` mempublikasikan pembaruan status saat worker memperbarui progres inferensi.

### Langkah 4: Telusur Cache Frontend & Parameter Navigasi Klien
1. Buka antarmuka peramban di `/app/generate` dan aktifkan Developer Tools (Console & Network tab).
2. Periksa parameter routing:
   - Pastikan URL memuat query parameter `jobId` jika diarahkan dari galeri library (`/app/generate?jobId=...`).
   - Verifikasi apakah `<Suspense>` boundary membungkus hook `useSearchParams` dengan benar.
3. Periksa React Query Cache TanStack:
   - Periksa state query `["generated-jobs"]`, `["library"]`, dan `["wallet"]`.
   - Pastikan `useLibrary` menggunakan `staleTime: 10_000` dan `refetchOnMount: true` (RCA 20261006).
   - Pastikan `useGenerateStudio` menginvalidasi `queryKeys.library()` segera setelah menerima event SSE `status: "succeeded"`.
