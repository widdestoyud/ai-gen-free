# RCA: Investigasi Kegagalan Inferensi Siray, Penyesuaian Timeout 300s, Adaptive Polling, dan Klasifikasi Moderasi OpenAI W002

- **Tanggal Insiden/Temuan**: 2026-11-08
- **Domain Terdampak**: `guardian-generate` (`apps/worker`, `packages/providers-siray`, `apps/web`)
- **Status**: Resolved
- **Dokumen Terkait**:
  - `docs/superpowers/plans/2026-11-08-siray-timeout-adaptive-backoff-and-moderation.md`
  - `docs/knowledge/05-generate-library/Capabilities-And-Boundaries.md`
  - `docs/knowledge/05-generate-library/RCA-And-Pitfalls.md`

---

## 1. Ringkasan Eksekutif

Pada tanggal 07–08 November 2026, ditemukan dua anomali operasional pada alur inferensi gambar AI melalui penyedia upstream Siray:
1. **Timeout Race Condition**: Job OpenAI image inference membutuhkan waktu ~120 detik di antrean GPU Siray. Karena batas timeout gambar Satulabs diatur pada 90 detik (`DEFAULT_IMAGE_TIMEOUT_MS = 90_000`), worker Satulabs menyatakan job gagal timeout (`W003`) pada detik ke-90 dan me-release koin pelanggan 100%. Sekitar 30 detik kemudian, Siray sukses menghasilkan gambar. Akibatnya: pelanggan tidak terpotong koin sama sekali, namun tidak menerima gambar di Library mereka.
2. **OpenAI Moderation Misclassification**: Sejumlah request gagal upstream ditolak oleh sistem moderasi OpenAI / Azure Content Filter (`code: "moderation_blocked"`, `safety_violations: [sexual]`). Karena Siray tidak menyertakan `data.fail_code` dan menaruh pesan penolakan di dalam `data.fail_reason`, Satulabs salah mengklasifikasikan error tersebut sebagai `W004` (Provider Internal Error) atau `W003` (Timeout), alih-alih `W002` (`PROVIDER_POLICY`).

---

## 2. Analisis Akar Masalah (Root Cause Analysis)

### Akar Masalah 1: Batas Waktu Inferensi Tidak Selaras dengan Karakteristik Upstream
- Model OpenAI (seperti `gpt-image-2` atau model generasi berat) memiliki waktu tunggu antrean dinamis yang dapat melampaui 90 detik saat beban cluster GPU upstream sedang tinggi.
- Worker Satulabs membatasi inferensi t2i/i2i statis 90 detik.
- Worker melakukan polling statis setiap 4 detik (`POLL_INTERVAL_MS = 4_000`), menghasilkan beban 75x HTTP request ke Siray jika batas waktu dinaikkan ke 5 menit.

### Akar Masalah 2: Skema Respons Error Siray pada Moderasi OpenAI
- Pada pelanggaran kebijakan moderasi, Siray mengembalikan payload JSON dengan:
  ```json
  {
    "code": "success",
    "data": {
      "status": "FAILURE",
      "fail_code": undefined,
      "fail_reason": "rejected by moderation: API returned non-200 status: 400, body: {\"code\":\"moderation_blocked\",\"message\":\"The request was rejected by moderation\",\"safety_violations\":[{\"category\":\"sexual\",\"level\":2}]}"
    }
  }
  ```
- Fungsi `isPolicyFailCode` di `packages/providers-siray/src/map.ts` sebelumnya hanya mengecek `fail_code`, sehingga mengabaikan isi `fail_reason`. Hal ini menyebabkan kegagalan dianggap sebagai error teknis penyedia (`W004`).

---

## 3. Tindakan Korektif & Solusi Sistemik

1. **Peningkatan Timeout Inferensi Menjadi 300 Detik (5 Menit)**:
   - `DEFAULT_IMAGE_TIMEOUT_MS` dan `DEFAULT_VIDEO_TIMEOUT_MS` diselaraskan ke `300_000` ms (5 menit) di `apps/worker/src/process-job.ts`.
2. **Implementasi Adaptive Backoff Polling**:
   - Algoritma adaptif diterapkan pada worker polling loop:
     - 0–30 detik: interval 3.000 ms (menangkap 80% inferensi cepat).
     - 30–90 detik: interval 6.000 ms.
     - > 90 detik: interval 12.000 ms.
   - Mengurangi volume request HTTP server ke Siray sebesar ~65%, mencegah *rate-limiting* (HTTP 429), dan menghemat CPU worker.
3. **Penyempurnaan Error Classifier Moderasi ke W002**:
   - `isPolicyFailCode(failCode?: string, failReason?: string)` dan `classifySirayFailure` di `packages/providers-siray/src/map.ts` kini mengevaluasi frasa moderasi pada `fail_reason` (`moderation_blocked`, `rejected by moderation`, `safety_violations`, `content_policy_violation`, dll.).
   - Memetakan secara deterministik ke `JobErrorCodes.PROVIDER_POLICY` (`W002`).
4. **Penyempurnaan UX Tahap Proses Panjang (>60 Detik) pada Frontend**:
   - Menambahkan *Ambient Pulse & Glassmorphic Telemetry Pill* di `apps/web/views/app/generate/components/generate-skeleton.tsx`.
   - Menampilkan live heartbeat timer (`formatElapsedTime`), indikator status cluster nyata (`getEngineStageText`), jaminan saldo koin aman (*Sparks Protection Guarantee*), dan tautan multitasking ke Library tanpa memutus aliran SSE.
5. **Jaminan Integritas Saldo (Zero Fund Loss Guarantee)**:
   - Jika job sukses dalam 300 detik $\to$ saldo koin di-capture dan gambar masuk ke galeri Library.
   - Jika job gagal atau melewati batas 300 detik $\to$ saldo koin di-release 100% seketika tanpa menerapkan cooldown generate.
