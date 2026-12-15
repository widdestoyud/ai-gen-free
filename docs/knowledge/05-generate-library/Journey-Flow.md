---
feature: generate
guardian: guardian-generate
doc_type: journey
source_commit: cb5f3d9
updated: 2026-10-23
tags: [guardian/generate, doc/journey]
---

> [!WARNING] Diekstrak dari commit cb5f3d9. Perubahan generate/library yang belum di-commit di main saat 2026-10-23 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.

# Alur Perjalanan Pengguna (Journey Flow): Studio AI, Eksekusi Job & Media Library (Generate)

Dokumen ini mendefinisikan tujuh alur perjalanan (*journey flow*) inti domain Studio AI, Eksekusi Job & Media Library (`guardian-generate`), mencakup alur Text-to-Image (T2I), Image-to-Image (I2I) dengan unggahan berkas multipart, inpainting dengan kanvas masking kuas, penyelamatan kredit saat job gagal, proteksi konkurensi tab kedua (HTTP 409), bantuan Magic Prompt & Chat completion, serta orkestrasi upscale gambar yang tersinkronisasi ke perpustakaan media (RCA 20261005 & 20261006).

---

## Journey 1: Text-to-Image (T2I) Submit → Worker Inference → Realtime SSE Progress → Output ke Media Library

Alur standar ketika pengguna memasukkan teks prompt di Studio Generate, memilih model abstrak kanonik, memilih aspek rasio, melakukan submit pekerjaan yang diakui dengan respons HTTP 202 `Accepted`, memantau progres inferensi secara realtime lewat koneksi Server-Sent Events (SSE), hingga gambar biner tersimpan di Object Storage dan muncul di galeri perpustakaan media.

### Diagram Alur Interaksi (Journey 1)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna Terautentikasi
  participant Studio as GenerateStudio (apps/web/views/app/generate/components/generate-studio.tsx)
  participant Hook as useGenerateStudio (apps/web/hooks/use-generate-studio.ts)
  participant API as Jobs API (/jobs & /customer/generated/:id/events)
  participant Ledger as Ledger Engine (packages/wallet/src/ledger.ts)
  participant Queue as BullMQ Queue ("generate")
  participant Worker as Worker Runner (apps/worker/src/process-job.ts)
  participant Provider as AI Provider Adapter (packages/providers-*)
  participant Storage as ObjectStorage Port (packages/storage)
  participant DB as PostgreSQL (Prisma)

  User->>Studio: Masukkan prompt, pilih model "t2i-standard", pilih rasio "3:2"
  Studio->>Hook: handleGenerateSubmit()
  Hook->>API: POST /api/jobs (body: mode, modelId, prompt, params, Idempotency-Key)
  activate API
  API->>DB: Cek cooldown (user.nextGenerateAt <= now) & batas 1 job aktif
  API->>DB: BEGIN TRANSACTION (SERIALIZABLE)
  API->>DB: SELECT "userId" FROM "Wallet" ... FOR UPDATE
  API->>Ledger: computeBalance(userId) -> assertEnoughPoints
  API->>DB: prisma.job.create(status: queued, modelId: "t2i-standard", cost)
  API->>DB: prisma.ledgerEntry.create(type: hold, status: pending, idempotencyKey: "hold:<jobId>")
  API->>DB: COMMIT TRANSACTION
  API->>Queue: deps.queue.add("generate", { jobId })
  API-->>Hook: HTTP 202 Accepted { job_id: "...", status: "queued", queue_position: 1 }
  deactivate API

  Hook->>Studio: Set activeJobId, tampilkan skeleton beranimasi gelombang
  Hook->>API: Buka koneksi SSE EventSource("/api/generate/:jobId/events")
  API-->>Hook: Event data: {"status": "queued", "progressPct": 0}

  Queue->>Worker: Dequeue job(jobId)
  activate Worker
  Worker->>DB: prisma.job.update(status: running, startedAt: now())
  Worker->>Provider: createGeneration(prompt, params dengan rasio kanonik)
  Worker->>DB: updateProgress(jobId, progressPct: 45)
  Worker-->>API: Redis publish "job-events:<jobId>" { progressPct: 45 }
  API-->>Hook: Event data: {"status": "running", "progressPct": 45}

  Provider-->>Worker: Inferensi sukses (URL output provider)
  Worker->>Worker: fetchOutputBytes & optimizeOutputImage
  Worker->>Storage: storage.put("outputs/<jobId>.webp", buffer)
  Worker->>DB: prisma.jobAsset.create(kind: "output", storageKey, expiresAt: now() + 14d)
  Worker->>Ledger: wallet.captureJob({ userId, jobId, amount })
  Worker->>DB: store.cooldownSeconds() -> hitung nextGenerateAt
  Worker->>DB: prisma.job.update(status: succeeded, finishedAt, nextGenerateAt)
  Worker->>DB: prisma.user.update(nextGenerateAt)
  Worker-->>API: Redis publish "job-events:<jobId>" { status: "succeeded", progressPct: 100 }
  deactivate Worker

  API-->>Hook: Event data: {"status": "succeeded", "output": {"url": "/customer/generated/<jobId>/file"}}
  Hook->>Hook: Invalidate queries [generatedJobs, library, wallet]
  Hook->>Studio: Tampilkan hasil gambar akhir di studio kanvas
  Studio->>User: Gambar tampil tajam, kredit terpotong, timer cooldown berjalan
```

### Rantai Langkah Telusur (Journey 1)

| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |
|---|---|---|---|---|---|---|
| 1. Form Input | `/app/generate` | `useGenerateStudio` | - | - | - | State form prompt, aspek rasio kanonik, dan model pilihan |
| 2. Submit Job | `/app/generate` | `useGenerateStudio:250-320` | `POST /api/jobs` | `POST /jobs` (`apps/api/src/routes/jobs.ts:320-365`) | `submitJob` (`apps/api/src/jobs/service.ts:13-162`) | Cek `nextGenerateAt`, lock row dompet, insert `Job` queued, insert `LedgerEntry` hold |
| 3. Enqueue | Background | - | - | - | BullMQ Queue `generate` (`apps/api/src/routes/jobs.ts:66-68`) | BullMQ redis job `{ jobId }` |
| 4. SSE Connect | `/app/generate` | `useGenerateStudio:360-450` | `GET /api/generate/:id/events` | `GET /customer/generated/:jobId/events` (`apps/api/src/routes/jobs.ts:533-648`) | Redis Pub/Sub multiplexer listener | Stream event SSE dengan heartbeat denyut 15 detik |
| 5. Eksekusi Worker | Background | - | - | - | `processGenerateJob` (`apps/worker/src/process-job.ts:116-415`) | Panggil adapter provider (`packages/providers-siray` atau `packages/providers-fal`) |
| 6. Simpan Output | Storage | - | - | - | `fetchOutputBytes`, `storage.put` (`packages/storage/src/s3-compatible.ts:40-70`) | Berkas WebP privat, insert `JobAsset` kind output TTL 14 hari |
| 7. Finalisasi Sukses | Background | - | - | - | `wallet.captureJob`, `store.succeed` (`apps/worker/src/process-job.ts:392-396`) | Mutasi capture posted, hold void, set `nextGenerateAt` di `Job` dan `User` |
| 8. UI Invalidation | `/app/generate` | `useGenerateStudio:380-410` | - | - | TanStack Query Cache | Invalidasi `queryKeys.generatedJobs()`, `queryKeys.library()`, `queryKeys.wallet()` |

---

## Journey 2: Image-to-Image (I2I) / Image-to-Video (I2V) dengan Unggahan Referensi

Alur pembuatan kreasi visual berbasis referensi gambar awal: pengguna mengunggah gambar melalui stream multipart ke endpoint upload, berkas dikompresi menjadi WebP dengan resolusi terkendali, disimpan privat di Object Storage, kemudian dijadikan referensi input untuk pembuatan job inferensi I2I atau video I2V.

### Diagram Alur Interaksi (Journey 2)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna
  participant Studio as GenerateStudio (apps/web/views/app/generate/components/generate-studio.tsx)
  participant UpAPI as Uploads API (/customer/uploads)
  participant UpServ as Upload Service (apps/api/src/uploads/service.ts)
  participant Storage as ObjectStorage Port (packages/storage)
  participant JobAPI as Jobs API (/jobs)
  participant Worker as Worker Runner (apps/worker/src/process-job.ts)
  participant DB as PostgreSQL (Prisma)

  User->>Studio: Pilih mode "i2i", klik unggah gambar referensi (< 5MB)
  Studio->>UpAPI: POST /api/customer-uploads (multipart/form-data)
  activate UpAPI
  UpAPI->>UpServ: processUpload(buffer, contentType, actorId)
  UpServ->>UpServ: Validasi MIME & ukuran (UploadConfig.limits.maxSizeBytes: 5MB)
  UpServ->>UpServ: sharp(buffer).resize(max: 2048).webp(quality: 82)
  UpServ->>Storage: storage.put("uploads/<userId>/<uploadId>.webp", webpBytes)
  UpServ->>DB: prisma.upload.create(id, userId, storageKey, bytes, width, height, expiresAt: now() + 24h)
  UpServ-->>UpAPI: { id: "up_123", url: "/customer/uploads/up_123/file", width, height }
  UpAPI-->>Studio: HTTP 200 { id, url, width, height }
  deactivate UpAPI

  Studio->>Studio: Tampilkan pratinjau thumbnail referensi di panel studio
  User->>Studio: Masukkan prompt modifikasi, klik "Generate"
  Studio->>JobAPI: POST /api/jobs (mode: "i2i", modelId: "i2i-standard", params: { image: "/customer/uploads/up_123/file" })
  activate JobAPI
  JobAPI->>DB: Validasi saldo, hold poin di ledger, insert Job queued
  JobAPI-->>Studio: HTTP 202 Accepted { job_id: "job_456" }
  deactivate JobAPI

  JobAPI->>Worker: Enqueue BullMQ
  Worker->>Worker: resolveInputImages(job.params.image) -> ambil bita dari ObjectStorage
  Worker->>Worker: Jalankan inferensi AI provider dengan bita referensi
  Worker->>DB: Selesaikan tugas, potong kredit hold -> capture, terapkan cooldown
```

### Rantai Langkah Telusur (Journey 2)

| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |
|---|---|---|---|---|---|---|
| 1. Pilih File | `/app/generate` | `GenerateStudio` | - | - | - | File gambar lokal (.png, .jpg, .webp) |
| 2. Upload Referensi | `/app/generate` | `useGenerateStudio` | `POST /api/customer-uploads` | `POST /customer/uploads` (`apps/api/src/routes/uploads.ts:132-174`) | `processUpload` (`apps/api/src/uploads/service.ts:100-240`) | Validasi batas 5 MB, WebP 82%, simpan ke S3 `uploads/...`, simpan `Upload` record |
| 3. Submit I2I | `/app/generate` | `useGenerateStudio` | `POST /api/jobs` | `POST /jobs` (`apps/api/src/routes/jobs.ts:320-365`) | `submitJob` (`apps/api/src/jobs/service.ts:13-162`) | Buat `Job` mode `i2i`, hold poin, masukkan parameter referensi berkas |
| 4. Resolver Worker | Background | - | - | - | `resolveInputImages` (`apps/worker/src/resolve-inputs.ts:1-120`) | Unduh berkas referensi dari internal storage key sebelum dikirim ke provider |
| 5. Output Generasi | `/app/generate` | `useGenerateStudio` | `GET /api/generate/:id/events` | `GET /customer/generated/:jobId/events` | `processGenerateJob` (`apps/worker/src/process-job.ts:116-415`) | Menghasilkan gambar baru berstatus `succeeded`, tercatat di galeri |

---

## Journey 3: Inpainting / Image Edit Interaktif dengan Kanvas Masking

Alur manipulasi area selektif pada gambar: pengguna membuka gambar di galeri media atau studio, mengaktifkan modal editor inpaint, menyapukan kuas masking di atas kanvas untuk menandai area yang ingin diubah, lalu mengirimkan payload mask bersama prompt pengganti ke endpoint inpainting backend.

### Diagram Alur Interaksi (Journey 3)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna
  participant Modal as InpaintEditorModal (apps/web/views/app/library/components/inpaint/inpaint-editor-modal.tsx)
  participant Canvas as MaskCanvas (apps/web/views/app/library/components/inpaint/mask-canvas.tsx)
  participant API as Jobs API (/generate/image-edit & /generate/inpaint*)
  participant Serv as Jobs Service (apps/api/src/jobs/service.ts)
  participant Worker as Worker Runner (apps/worker/src/process-job.ts)
  participant DB as PostgreSQL (Prisma)

  User->>Modal: Buka aksi "Inpaint / Edit Area" pada gambar tertentu
  Modal->>Canvas: Muat gambar dasar ke lapisan kanvas latar
  User->>Canvas: Sapukan kuas (brush) pada area objek yang ingin diganti
  Canvas->>Canvas: Buat biner black/white alpha mask (putih = area diubah)
  User->>Modal: Ketik prompt baru: "tambahkan kacamata hitam gaya cyberpunk"
  Modal->>Modal: Ekspor mask biner ke data URL / storage upload
  Modal->>API: POST /api/generate/inpaint (image, mask, prompt, model: "image-inpaint")
  activate API
  API->>Serv: handleInpaintGenerate -> submitJob(mode: "inpaint")
  Serv->>DB: Validasi saldo koin inpainting, hold kredit, catat Job queued
  Serv-->>Modal: HTTP 202 Accepted { job_id: "job_inp_789" }
  deactivate API

  Modal->>Modal: Tutup editor inpaint, arahkan ke /app/generate?jobId=job_inp_789
  API->>Worker: Enqueue BullMQ
  Worker->>Worker: Ambil gambar dasar + mask -> teruskan ke provider inpaint
  Worker->>DB: Simpan output komposit, capture poin, terapkan cooldown
```

### Rantai Langkah Telusur (Journey 3)

| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |
|---|---|---|---|---|---|---|
| 1. Buka Inpaint | `/app/library` | `MediaDetailModal` | - | - | - | Gambar referensi asal (`JobAsset` atau `Upload`) |
| 2. Gambar Masking | `/app/library` | `InpaintEditorModal` & `MaskCanvas` | - | - | - | Lapisan kuas transparan beresolusi identik dengan gambar sumber |
| 3. Submit Inpaint | `/app/library` | `InpaintEditorModal` | `POST /api/generate/inpaint` | `POST /generate/image-edit` (`apps/api/src/routes/jobs.ts:192-265`) | `submitJob` (`apps/api/src/jobs/service.ts:13-162`) | Parameter `image`, `mask`, `prompt`, `modelId: "image-inpaint"`, hold poin |
| 4. Navigasi Studio | `/app/generate` | `useGenerateStudio` | - | - | Next.js Router | Pindah rute `/app/generate?jobId=...`, deteksi instan URL jobId, animasi skeleton |
| 5. Hasil Selesai | `/app/generate` | `useGenerateStudio` | `GET /api/generate/:id/events` | `GET /customer/generated/:jobId/events` | `processGenerateJob` | Gambar komposit tersimpan di storage, query library di-refresh |

---

## Journey 4: Kegagalan Pengerjaan Inferensi → Pembatalan Kredit (Release) & Tanpa Cooldown

Alur mitigasi kesalahan komputasi: jika penyedia AI mengalami kelebihan beban, timeout jaringan, atau kuota habis, worker menangkap eksepsi tersebut, membebaskan kredit koin pengguna yang sebelumnya ditahan (*releaseJob*), mengubah status pekerjaan menjadi `failed`, serta **tidak menetapkan batas waktu cooldown** agar pengguna tidak dirugikan.

### Diagram Alur Interaksi (Journey 4)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna Terautentikasi
  participant Studio as GenerateStudio (apps/web/views/app/generate/components/generate-studio.tsx)
  participant Hook as useGenerateStudio (apps/web/hooks/use-generate-studio.ts)
  participant API as Jobs API (/customer/generated/:jobId/events)
  participant Worker as Worker Runner (apps/worker/src/process-job.ts)
  participant Fail as Failure Classifier (apps/worker/src/failure-source.ts)
  participant Ledger as Ledger Engine (packages/wallet/src/ledger.ts)
  participant DB as PostgreSQL (Prisma)

  Hook->>API: Job sebelumnya diterima (hold: 15 poin, status: queued)
  Worker->>Worker: Jalankan proses inferensi ke provider pihak ketiga
  activate Worker
  Note over Worker: Provider melempar ProviderTimeoutError / 503 Overloaded
  Worker->>Fail: classifyJobFailure(errorCode, err) -> source: "provider"
  Worker->>Ledger: wallet.releaseJob({ userId, jobId, amount: 15 })
  activate Ledger
  Ledger->>DB: BEGIN TRANSACTION (SERIALIZABLE)
  Ledger->>DB: SELECT "userId" FROM "Wallet" ... FOR UPDATE
  Ledger->>DB: prisma.ledgerEntry.create(type: release, status: posted, idempotencyKey: "release:<jobId>")
  Ledger->>DB: prisma.ledgerEntry.updateMany(where: "hold:<jobId>", status: void)
  Ledger->>DB: COMMIT TRANSACTION
  deactivate Ledger

  Worker->>DB: store.fail(jobId, { errorCode: "PROVIDER_TIMEOUT", finishedAt: now() })
  Note over Worker,DB: user.nextGenerateAt TIDAK DIPERBARUI (TANPA COOLDOWN)
  Worker-->>API: Redis publish "job-events:<jobId>" { status: "failed", errorCode: "PROVIDER_TIMEOUT" }
  deactivate Worker

  API-->>Hook: Event data: {"status": "failed", "errorCode": "PROVIDER_TIMEOUT"}
  Hook->>Hook: Invalidate queries [wallet, generatedJobs]
  Hook->>Studio: Hentikan skeleton, tampilkan pesan kesalahan ramah pengguna
  Studio->>User: "Server AI sedang sibuk. Koin Anda telah dikembalikan secara utuh."
  Note over User,Studio: Pengguna dapat langsung menekan tombol generate kembali tanpa masa tunggu cooldown!
```

### Rantai Langkah Telusur (Journey 4)

| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |
|---|---|---|---|---|---|---|
| 1. Error Terjadi | Background | - | - | - | `processGenerateJob` (`apps/worker/src/process-job.ts:380-435`) | Eksepsi kegagalan provider atau storage |
| 2. Klasifikasi Error | Background | - | - | - | `classifyJobFailure` (`apps/worker/src/failure-source.ts:1-90`) | Labeling sumber kesalahan (`provider`, `storage`, atau `app`) |
| 3. Pembebasan Koin | Background | - | - | - | `wallet.releaseJob` (`packages/wallet/src/ledger.ts:225-257`) | Entri `hold` diubah menjadi `void`, entri `release` dicatat `posted` |
| 4. Update Status Job | Database | - | - | - | `store.fail` (`apps/worker/src/store.ts:135-141`) | Status job diubah ke `failed`; kolom `user.nextGenerateAt` dibiarkan kosong/utuh |
| 5. Notifikasi SSE | `/app/generate` | `useGenerateStudio:415-445` | `GET /api/generate/:id/events` | `GET /customer/generated/:jobId/events` | Redis Pub/Sub handler | Payload SSE berstatus `failed` dengan kode kesalahan terstruktur |
| 6. UI Reset | `/app/generate` | `useGenerateStudio` | - | - | UI Alert & TanStack Query | Saldo koin di-refresh seketika, tombol submit langsung aktif tanpa timer cooldown |

---

## Journey 5: Tab Browser Kedua Menjalankan Submit Bersamaan → Penolakan 409 `JOB_IN_PROGRESS`

Alur penegakan integritas konkurensi: pengguna membuka aplikasi pada dua tab browser berbeda, memicu pekerjaan di Tab 1, lalu mencoba melakukan submit generasi lain di Tab 2 saat pekerjaan pertama masih berjalan di antrean atau worker. Sistem menolak permintaan di Tab 2 dengan kode status HTTP 409 `JOB_IN_PROGRESS`.

### Diagram Alur Interaksi (Journey 5)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna
  participant Tab1 as Browser Tab 1 (/app/generate)
  participant Tab2 as Browser Tab 2 (/app/generate)
  participant API as Jobs API (POST /jobs)
  participant Serv as Jobs Service (apps/api/src/jobs/service.ts)
  participant DB as PostgreSQL (Prisma)

  User->>Tab1: Klik "Generate" (Job A)
  Tab1->>API: POST /api/jobs (Idempotency-Key: "key-tab-1")
  API->>Serv: submitJob(...)
  Serv->>DB: prisma.job.create(status: queued)
  Serv-->>Tab1: HTTP 202 Accepted { job_id: "job_A", status: "queued" }
  Note over Tab1: Tab 1 mulai memantau progres Job A via SSE

  User->>Tab2: Buka tab lain, klik "Generate" (Job B)
  Tab2->>API: POST /api/jobs (Idempotency-Key: "key-tab-2")
  activate API
  API->>Serv: submitJob(...)
  Serv->>DB: prisma.job.findFirst({ where: { userId, status: { in: [queued, running] } } })
  DB-->>Serv: Ditemukan Job A yang masih aktif!
  Serv-->>API: Lempar AppError(ErrorCodes.JOB_IN_PROGRESS, 409)
  API-->>Tab2: HTTP 409 Conflict {"error": {"code": "JOB_IN_PROGRESS", "message": "Masih ada generate yang berjalan"}}
  deactivate API

  Tab2->>Tab2: Tangkap error 409 di mutasi useGenerateStudio
  Tab2->>User: Tampilkan banner peringatan: "Pekerjaan sebelumnya masih diproses. Harap tunggu hingga selesai."
```

### Rantai Langkah Telusur (Journey 5)

| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |
|---|---|---|---|---|---|---|
| 1. Submit Tab 1 | `/app/generate` (Tab 1) | `useGenerateStudio` | `POST /api/jobs` | `POST /jobs` | `submitJob` | Job A berhasil masuk database dengan status `queued` |
| 2. Submit Tab 2 | `/app/generate` (Tab 2) | `useGenerateStudio` | `POST /api/jobs` | `POST /jobs` | `submitJob` (`apps/api/src/jobs/service.ts:67-72`) | Mengevaluasi pekerjaan aktif milik `userId` di database |
| 3. Deteksi Konflik | Backend | - | - | - | Validasi status aktif | Menemukan job berstatus `queued` atau `running` |
| 4. Respons Penolakan | `/app/generate` (Tab 2) | `useGenerateStudio` | - | - | HTTP 409 | Mengembalikan kode kesalahan `JOB_IN_PROGRESS` |
| 5. Tampilan Peringatan | `/app/generate` (Tab 2) | `useGenerateStudio` | - | - | Komponen Notifikasi UI | Menampilkan banner peringatan konflik pengerjaan aktif tanpa memotong koin |

---

## Journey 6: Peningkatan Prompt Visual (Magic Prompt) & Sesi Percakapan AI (Chat Completion)

Alur bantuan kreatif otomatis: pengguna menulis draf prompt sederhana, menekan tombol "Magic Prompt", sistem menghubungi engine kecerdasan buatan teks Kelontong untuk memperluas prompt menjadi deskripsi visual sinematik berkualitas tinggi tanpa meninggalkan halaman, atau pengguna berinteraksi melalui sesi chat percakapan terpadu.

### Diagram Alur Interaksi (Journey 6)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna Terautentikasi
  participant Studio as GenerateStudio (apps/web/views/app/generate/components/generate-studio.tsx)
  participant API as Chat & Prompt API (/generate/magic-prompt & /generate/chat)
  participant Magic as Magic Prompt Engine (apps/api/src/chat/magic-prompt.ts)
  participant ChatServ as Chat Service (apps/api/src/chat/chat-service.ts)
  participant Kelontong as Kelontong AI Client (apps/api/src/chat/kelontong.ts)
  participant DB as PostgreSQL (Prisma)

  User->>Studio: Tulis prompt sederhana: "seekor kucing di taman"
  User->>Studio: Klik tombol "Magic Prompt" (ikon tongkat ajaib)
  Studio->>API: POST /api/generate/magic-prompt { prompt: "seekor kucing di taman", style: "cinematic" }
  activate API
  API->>Magic: enhancePromptWithMagicPrompt(req)
  Magic->>Kelontong: sendKelontongChatCompletion(messages: [SYSTEM_INSTRUCTION, userPrompt])
  Kelontong-->>Magic: Respons teks terperinci: "A fluffy Scottish fold cat resting in a lush sunlit garden, cinematic 85mm lens..."
  Magic-->>API: { enhancedPrompt: "...", originalPrompt: "...", model: "gpt-5.6-sol" }
  API-->>Studio: HTTP 200 { enhancedPrompt, originalPrompt }
  deactivate API

  Studio->>Studio: Otomatis perbarui textarea prompt dengan kalimat yang diperkaya
  Studio->>User: Prompt siap digenerasikan dengan detail pencahayaan dan komposisi profesional

  opt Alur Interaksi Chat Percakapan AI
    User->>API: POST /api/generate/chat { prompt: "Berikan 3 variasi konsep", sessionId: "sess_1" }
    API->>ChatServ: processGenerateChat(userId, body)
    ChatServ->>DB: prisma.chatMessage.findMany(sessionId: "sess_1")
    ChatServ->>Kelontong: Kirim riwayat percakapan ke Kelontong
    Kelontong-->>ChatServ: Jawaban asisten AI
    ChatServ->>DB: prisma.chatMessage.createMany(pesan user & assistant)
    ChatServ-->>API: { choices: [...], sessionId: "sess_1" }
    API-->>User: Tampilkan balasan percakapan di panel bantuan AI
  end
```

### Rantai Langkah Telusur (Journey 6)

| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |
|---|---|---|---|---|---|---|
| 1. Klik Magic Prompt | `/app/generate` | `GenerateStudio:120-160` | - | - | - | String masukan prompt pengguna |
| 2. Panggil API Magic | `/app/generate` | `useGenerateStudio` | `POST /api/generate/magic-prompt` | `POST /generate/magic-prompt` (`apps/api/src/routes/jobs.ts:270-272`) | `enhancePromptWithMagicPrompt` (`apps/api/src/chat/magic-prompt.ts:25-73`) | Validasi string prompt tidak kosong |
| 3. Inferensi Prompt | Backend | - | - | - | `sendKelontongChatCompletion` (`apps/api/src/chat/kelontong.ts:1-75`) | Instruksi sistem visual prompt engineering dengan parameter model teks |
| 4. Update Form UI | `/app/generate` | `GenerateStudio` | - | - | State form prompt | Textarea prompt terisi prompt kaya baru |
| 5. Chat Percakapan | `/app/generate` | Chat Controller | `POST /api/generate/chat` | `POST /generate/chat` (`apps/api/src/routes/jobs.ts:268-272`) | `processGenerateChat` (`apps/api/src/chat/chat-service.ts:27-120`) | Riwayat pesan tersimpan di tabel `ChatSession` (`prisma/schema.prisma:415-427`) dan `ChatMessage` (`prisma/schema.prisma:429-436`) |

---

## Journey 7: Upscale 4x dari Modal Detail Media → Sinkronisasi Cache & Muncul di Galeri Library

Alur peningkatan resolusi gambar (4x Upscale) yang diinisiasi dari galeri media: alur ini secara ketat menerapkan mitigasi RCA 20261005 (navigasi menyertakan parameter `jobId`, integrasi Suspense boundary, deteksi instan pada studio) dan RCA 20261006 (invalidasi query `queryKeys.library()` saat selesai, kebijakan `staleTime: 10_000`, serta backend search matching yang mengenali kata kunci "upscale" pada item tanpa prompt).

### Diagram Alur Interaksi (Journey 7)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengguna Terautentikasi
  participant Lib as LibraryView (/app/library)
  participant Modal as MediaDetailModal (apps/web/views/app/library/components/media-detail-modal.tsx)
  participant Studio as GenerateStudio (/app/generate)
  participant Hook as useGenerateStudio (apps/web/hooks/use-generate-studio.ts)
  participant LibHook as useLibrary (apps/web/hooks/use-library.ts)
  participant API as Jobs API (/jobs & /customer/library)
  participant Worker as Worker Runner (apps/worker/src/process-job.ts)
  participant DB as PostgreSQL (Prisma)

  User->>Lib: Klik item media di galeri perpustakaan
  Lib->>Modal: Buka MediaDetailModal dengan metadata media terpilih
  User->>Modal: Klik tombol "Mulai Upscale" (4x Upscale)
  Modal->>API: POST /api/generate (modelId: "image-upscale", mode: "i2i", prompt: "", params: { upscale_factor: 4.0 })
  activate API
  API->>DB: Hold poin upscale, catat Job queued
  API-->>Modal: HTTP 202 Accepted { job_id: "job_up_999" }
  deactivate API

  Note over Modal: Mitigasi RCA 20261005: Navigasi membawa jobId & Invalidate cache
  Modal->>Modal: queryClient.invalidateQueries([generatedJobs, library, wallet])
  Modal->>Studio: router.push("/app/generate?jobId=job_up_999")

  activate Studio
  Studio->>Hook: Inisialisasi initial render
  Hook->>Hook: Baca urlJobId dari useSearchParams().get("jobId")
  Hook->>Studio: Tampilkan animasi progress skeleton upscale secara instan!
  Hook->>API: Hubungkan SSE EventSource("/api/generate/job_up_999/events")
  deactivate Studio

  Worker->>Worker: Proses 4x upscale via Fal.ai -> unggah WebP resolusi tinggi ke ObjectStorage
  Worker->>DB: Simpan JobAsset output, capture kredit, set nextGenerateAt
  Worker-->>API: Redis publish "job-events:job_up_999" { status: "succeeded", progressPct: 100 }
  API-->>Hook: Event data: {"status": "succeeded"}

  Note over Hook: Mitigasi RCA 20261006: Invalidate query library otomatis
  Hook->>Hook: queryClient.invalidateQueries(queryKeys.library())
  Hook->>Studio: Tampilkan perbandingan gambar upscale selesai

  User->>Lib: Buka kembali halaman /app/library
  Lib->>LibHook: Render LibraryView
  Note over LibHook: refetchOnMount: true & staleTime: 10s (RCA 20261006)
  LibHook->>API: GET /api/customer/library (pencarian backend mencocokkan isUpscale)
  API->>DB: listCustomerLibrary -> ambil Job succeeded dengan output asset
  API-->>LibHook: { items: [..., { id: "job_up_999", model_id: "image-upscale", ... }] }
  LibHook-->>Lib: Render gambar hasil upscale 4x secara tajam di baris teratas galeri!
```

### Rantai Langkah Telusur (Journey 7)

| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |
|---|---|---|---|---|---|---|
| 1. Trigger Upscale | `/app/library` | `MediaDetailModal:150-200` | `POST /api/generate` | `POST /jobs` (`apps/api/src/routes/jobs.ts:320-365`) | `submitJob` (`apps/api/src/jobs/service.ts:13-162`) | Buat job `image-upscale` dengan parameter faktor skala 4.0 |
| 2. Navigasi & Redirect | `/app/library` | `MediaDetailModal` | - | - | Next.js Router (RCA 20261005) | `router.push('/app/generate?jobId=...')` dan invalidasi cache query lokal |
| 3. Suspense & Mount | `/app/generate` | `useGenerateStudio:100-140` | - | - | React Suspense boundary | Membaca `urlJobId`, menginisialisasi skeleton aktif tanpa menunggu network response |
| 4. Inferensi Upscale | Background | - | - | - | `processGenerateJob` (`apps/worker/src/process-job.ts:116-415`) | Menjalankan model resolusi tinggi provider, menyimpan aset output 4x ke storage |
| 5. Invalidasi Selesai | `/app/generate` | `useGenerateStudio:380-410` | `GET /api/generate/:id/events` | `GET /customer/generated/:jobId/events` | SSE listener (RCA 20261006) | Invalidasi seketika `queryKeys.library()` saat status job berganti ke `succeeded` |
| 6. Tampil di Library | `/app/library` | `useLibrary:80-120` | `GET /api/customer/library` | `GET /customer/library` (`apps/api/src/routes/jobs.ts:374-430`) | `listCustomerLibrary` (`apps/api/src/jobs/service.ts:258-450`) | Matching filter mengenali kata kunci "upscale" pada prompt kosong; gambar tampil di galeri |
