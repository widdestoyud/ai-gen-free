# Siray Inference Timeout 300s, Adaptive Backoff Polling, Moderation Mapping & Extended UI Status Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mengatasi kegagalan job akibat perbedaan timeout antara Satulabs (90 detik) dan antrean upstream OpenAI di Siray (~120+ detik) dengan menaikkan timeout gambar menjadi 300 detik (5 menit), mengimplementasikan Adaptive Backoff Polling (3s → 6s → 12s) untuk efisiensi beban server hingga 65%, memperbaiki klasifikasi error moderasi OpenAI pada Siray menjadi `W002` (`PROVIDER_POLICY`), meningkatkan UX status pemrosesan panjang (>60 detik) pada UI studio generate, serta menjamin 100% keadilan saldo pelanggan (zero fund loss guarantee).

**Architecture:**
1. **Worker Polling & Timeout Layer (`apps/worker/src/process-job.ts`)**: Menaikkan `DEFAULT_IMAGE_TIMEOUT_MS` dari 90.000 ms menjadi 300.000 ms (5 menit) dan menyelaraskan `resolveJobTimeoutMs`. Mengganti polling statis `4_000 ms` dengan algoritma **Adaptive Backoff Polling** (`resolveAdaptivePollIntervalMs`): $0-30\text{s} \to 3000\text{ms}$, $30-90\text{s} \to 6000\text{ms}$, $>90\text{s} \to 12000\text{ms}$.
2. **Provider Mapping Layer (`packages/providers-siray/src/map.ts` & `src/siray.ts`)**: Memperluas deteksi pelanggaran kebijakan konten pada `isPolicyFailCode` / `classifySirayFailure` agar tidak hanya mengecek `fail_code`, tetapi juga mengevaluasi `fail_reason` dari payload Siray/OpenAI (seperti `moderation_blocked`, `rejected by moderation`, `safety_violations`). Memetakan kegagalan tersebut secara akurat ke `JobErrorCodes.PROVIDER_POLICY` (`W002`), bukan `W004` (Provider Internal Error) atau `W003` (Timeout).
3. **Frontend UX & Extended Progress (`apps/web/views/app/generate/components/generate-skeleton.tsx`)**: Menambahkan visual reassurance saat inferensi memakan waktu $> 60$ detik (menampilkan pesan penenang antrean GPU padat dan status aman di latar belakang) tanpa memutus alur streaming SSE (`/api/generate/:id/events`).
4. **Ledger Integrity (Zero Fund Loss)**: Menjaga integritas hold/capture/release: jika generate sukses dalam 300s $\to$ capture koin & simpan gambar ke library; jika gagal atau timeout $>300$s $\to$ release koin seketika & user dapat generate ulang.

**Tech Stack:** Node.js 22, TypeScript, BullMQ, Fastify, Redis Pub/Sub & SSE, Mantine 8, Node.js Native Test Runner (`node:test`).

**Spec:** SDLC Unit `TASK-20261108-SIRAY-TIMEOUT-AND-MODERATION` & RCA investigasi kegagalan request ID Siray `20261107231332179531265CmxJTISA` dan moderasi `20261108155346815490592WOYsNd7M`.

---

## Global Constraints

- **ADR 0012 Compliance**: Perubahan dibatasi pada layer adapter I/O (`packages/providers-siray`), worker queue (`apps/worker`), dan komponen skeleton generate (`apps/web`). Kontrak domain `GenerationProvider` di `packages/core` tetap dihormati tanpa membocorkan tipe spesifik upstream.
- **ADR 0014 & 0016 Compliance**: Tidak ada modifikasi payload auth atau query string API.
- **ADR 0017 Compliance**: Penataan komponen UI di `apps/web` tetap terisolasi di `views/app/generate/components/` dan tidak menggunakan inline styles `style={{ ... }}` melainkan Mantine classes.
- **Single Session & Single Active Job**: Aturan mutlak 1 job aktif per user tetap dipertahankan; tidak ada pemrosesan paralel yang melanggar batas konkurensi database/redis.
- **Upstream Vendor Secrecy**: Nama upstream vendor (OpenAI, Bytedance, Azure, Siray) **DILARANG** bocor ke UI pelanggan atau pesan error publik (hanya kode abstrak `W002`, `W003`, dsb.).
- **Zero Database Schema Change**: Dilarang mengubah `prisma/schema.prisma`.

---

## Review Focus

1. **Moderation Block Classification**: Payload Siray dengan `data.fail_code = undefined` dan `data.fail_reason = "...moderation_blocked...safety_violations=[sexual]..."` wajib menghasilkan `errorCode: "W002"` (`PROVIDER_POLICY`), bukan `"W004"` atau `"W003"`.
2. **Dynamic Polling Step Jumps**: Fungsi `resolveAdaptivePollIntervalMs` harus menghasilkan tepat:
   - 3.000 ms saat elapsed $< 30$ detik
   - 6.000 ms saat 30 detik $\le$ elapsed $< 90$ detik
   - 12.000 ms saat elapsed $\ge 90$ detik
3. **Timeout Boundary**: Job gambar (`t2i`, `i2i`) harus berjalan hingga 300.000 ms (5 menit) sebelum melempar `W003` (`PROVIDER_TIMEOUT`).
4. **Ledger Hold Release on Moderation**: Saat terjadi moderasi upstream (`W002`), saldo yang di-hold wajib di-release seketika tanpa menerapkan cooldown generate ke user.
5. **No Infinite Re-render in GenerateSkeleton**: Timer 60 detik pada skeleton frontend harus dibersihkan (`clearInterval`) saat unmount dan tidak menyebabkan infinite loop re-render.

---

### Task 1: Provider Mapping - Klasifikasi Error Moderasi OpenAI Siray ke W002 (BE-1)

**Files:**
- Modify: `packages/providers-siray/src/map.ts`
- Modify: `packages/providers-siray/src/siray.ts:110-125`
- Test: `packages/providers-siray/src/map.test.ts`
- Test: `packages/providers-siray/src/siray.test.ts`

**Interfaces:**
- Consumes: `failCode?: string`, `failReason?: string`
- Produces: `isPolicyFail(failCode?: string, failReason?: string): boolean`, `classifySirayFailure(failCode?: string, failReason?: string): string`

- [ ] **Step 1: Tulis unit test untuk deteksi moderasi berdasarkan `fail_reason` di `packages/providers-siray/src/map.test.ts`**

```ts
test("detects policy failure from fail_reason when fail_code is undefined or generic", () => {
  assert.equal(
    isPolicyFailCode(undefined, "rejected by moderation: API returned non-200 status: 400, body: {\"code\":\"moderation_blocked\",\"safety_violations\":[\"sexual\"]}"),
    true
  );
  assert.equal(
    isPolicyFailCode(undefined, "rejected by moderation"),
    true
  );
  assert.equal(
    classifySirayFailure(undefined, "Azure OpenAI content filter: safety_violations=[sexual]"),
    JobErrorCodes.PROVIDER_POLICY
  );
  assert.equal(
    classifySirayFailure(undefined, "Connection timeout to upstream model"),
    JobErrorCodes.PROVIDER_ERROR
  );
});
```

- [ ] **Step 2: Jalankan test untuk memastikan test gagal (Red)**

```bash
pnpm --filter @ai-gen-free/providers-siray test
```

- [ ] **Step 3: Implementasikan deteksi `failReason` di `packages/providers-siray/src/map.ts`**

Perbarui fungsi:
```ts
export function isPolicyFailCode(failCode?: string, failReason?: string): boolean {
  if (failCode) {
    const compact = failCode.replace(/[^a-zA-Z]/g, "").toLowerCase();
    if (compact === "contentpolicyviolation" || compact.endsWith("sensitivecontentdetected")) {
      return true;
    }
  }
  if (failReason) {
    const reason = failReason.toLowerCase();
    if (
      reason.includes("moderation_blocked") ||
      reason.includes("rejected by moderation") ||
      reason.includes("content_policy_violation") ||
      reason.includes("safety_violations") ||
      reason.includes("sensitive_content") ||
      reason.includes("content filter")
    ) {
      return true;
    }
  }
  return false;
}

export function classifySirayFailure(failCode?: string, failReason?: string): string {
  if (isPolicyFailCode(failCode, failReason)) return JobErrorCodes.PROVIDER_POLICY;
  return JobErrorCodes.PROVIDER_ERROR;
}
```

- [ ] **Step 4: Update `packages/providers-siray/src/siray.ts` pada baris 112-118**

Pastikan `data.fail_reason` dioper ke `classifySirayFailure`:
```ts
    if (state === "failed") {
      return {
        state,
        errorCode: classifySirayFailure(data.fail_code, data.fail_reason),
        progress: parseSirayProgress(data.progress),
      };
    }
```

- [ ] **Step 5: Tambahkan unit test end-to-end getStatus di `packages/providers-siray/src/siray.test.ts`**

Uji bahwa Siray task data dengan `fail_reason` moderasi menghasilkan status `failed` dengan `errorCode: JobErrorCodes.PROVIDER_POLICY` (`W002`).

- [ ] **Step 6: Jalankan test package providers-siray untuk verifikasi hijau (Green)**

```bash
pnpm --filter @ai-gen-free/providers-siray test
```

- [ ] **Step 7: Commit perubahan BE-1**

```bash
git add packages/providers-siray/
git commit -m "fix(providers-siray): map OpenAI moderation fail_reason to W002 PROVIDER_POLICY"
```

---

### Task 2: Worker Timeout 300s & Adaptive Backoff Polling (BE-2)

**Files:**
- Modify: `apps/worker/src/process-job.ts:38-52, 230-285`
- Modify: `apps/worker/src/process-job.test.ts:740-755`

**Interfaces:**
- `DEFAULT_IMAGE_TIMEOUT_MS`: 300.000 ms
- `resolveAdaptivePollIntervalMs(elapsedMs: number): number`:
  - `elapsedMs < 30_000`: 3.000 ms
  - `elapsedMs < 90_000`: 6.000 ms
  - `else`: 12.000 ms

- [ ] **Step 1: Tulis unit test untuk `resolveAdaptivePollIntervalMs` dan `resolveJobTimeoutMs` di `apps/worker/src/process-job.test.ts`**

Perbarui test `resolveJobTimeoutMs resolves 90s for image and 240s for video` menjadi:
```ts
test("resolveJobTimeoutMs resolves 300s for image and 300s for video default", () => {
  assert.equal(resolveJobTimeoutMs("t2i"), 300_000);
  assert.equal(resolveJobTimeoutMs("i2i"), 300_000);
  assert.equal(resolveJobTimeoutMs("t2v"), 300_000);
  assert.equal(resolveJobTimeoutMs("i2v"), 300_000);
  assert.equal(resolveJobTimeoutMs("t2i", 45_000), 45_000);
});

test("resolveAdaptivePollIntervalMs adapts interval according to elapsed time", () => {
  assert.equal(resolveAdaptivePollIntervalMs(0), 3_000);
  assert.equal(resolveAdaptivePollIntervalMs(15_000), 3_000);
  assert.equal(resolveAdaptivePollIntervalMs(29_999), 3_000);
  assert.equal(resolveAdaptivePollIntervalMs(30_000), 6_000);
  assert.equal(resolveAdaptivePollIntervalMs(60_000), 6_000);
  assert.equal(resolveAdaptivePollIntervalMs(89_999), 6_000);
  assert.equal(resolveAdaptivePollIntervalMs(90_000), 12_000);
  assert.equal(resolveAdaptivePollIntervalMs(180_000), 12_000);
});
```

- [ ] **Step 2: Jalankan test worker untuk memastikan test gagal (Red)**

```bash
pnpm --filter @ai-gen-free/worker test
```

- [ ] **Step 3: Implementasikan perubahan di `apps/worker/src/process-job.ts`**

1. Ubah timeout default:
```ts
export const DEFAULT_IMAGE_TIMEOUT_MS = Number(process.env.IMAGE_JOB_TIMEOUT_MS ?? 300_000);
export const DEFAULT_VIDEO_TIMEOUT_MS = Number(process.env.VIDEO_JOB_TIMEOUT_MS ?? 300_000);
```

2. Tambahkan fungsi helper exportable:
```ts
export function resolveAdaptivePollIntervalMs(elapsedMs: number): number {
  if (elapsedMs < 30_000) return 3_000;
  if (elapsedMs < 90_000) return 6_000;
  return 12_000;
}
```

3. Pada polling loop `while (true)`:
```ts
      const elapsedMs = now().getTime() - startedAt.getTime();
      if (elapsedMs > timeoutMs) {
        await cleanupTempStorage();
        await failJob(running, JobErrorCodes.PROVIDER_TIMEOUT, opts, wallet, now, { sourceHint: "siray" });
        return;
      }
      // ... getStatus & handle state ...
      const nextSleepMs = resolveAdaptivePollIntervalMs(elapsedMs);
      await sleep(nextSleepMs);
```

- [ ] **Step 4: Jalankan test worker untuk memastikan seluruh 43+ tes lulus (Green)**

```bash
pnpm --filter @ai-gen-free/worker test
```

- [ ] **Step 5: Commit perubahan BE-2**

```bash
git add apps/worker/
git commit -m "feat(worker): extend image timeout to 300s and introduce adaptive backoff polling"
```

---

### Task 3: Extended Processing UX & Status Reassurance pada Frontend (FE-1)

**Files:**
- Modify: `apps/web/views/app/generate/components/generate-skeleton.tsx`
- Modify: `apps/web/views/app/generate/components/generate-studio.module.css` (jika butuh badge/indikator style)

**UX Requirements:**
- Ketika proses generate sedang berlangsung (`ctrl.isGenerating`), tambahkan timer penghitung waktu tunggu (elapsed timer).
- Jika elapsed time $\ge 60$ detik, tampilkan pesan penenang visual:
  `"✨ Antrean GPU upstream sedang tinggi. Kreasi Anda tetap diproses dengan aman di latar belakang..."`
- Tampilan tetap selaras dengan sistem desain Mantine tanpa inline styles (`style={{...}}`).
- Menjaga koneksi SSE tetap hidup tanpa melakukan refetch polling berkala (`refetchInterval`).

- [ ] **Step 1: Tambahkan state elapsed time & contextual hint pada `GenerateSkeleton`**

Di `apps/web/views/app/generate/components/generate-skeleton.tsx`:
```tsx
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
```

Jika `elapsedSeconds >= 60`, tampilkan baris keterangan penenang di bawah active message:
```tsx
  {elapsedSeconds >= 60 ? (
    <Text size="xs" c="dimmed" ta="center" mt={4} className={classes.skeletonQueueNote}>
      Antrean GPU sedang padat, kreasi Anda tetap diproses dengan aman...
    </Text>
  ) : null}
```

- [ ] **Step 2: Tambahkan style class di `generate-studio.module.css`**

```css
.skeletonQueueNote {
  color: var(--mantine-color-yellow-4);
  font-size: 11px;
  opacity: 0.9;
  letter-spacing: 0.2px;
  animation: fadeIn 0.4s ease;
}
```

- [ ] **Step 3: Uji compile TypeScript frontend**

```bash
pnpm --filter @ai-gen-free/web build
```

- [ ] **Step 4: Commit perubahan FE-1**

```bash
git add apps/web/
git commit -m "feat(web): add extended processing reassurance note after 60s generation wait"
```

---

### Task 4: Verifikasi Komprehensif Monorepo & Deployment (QA-1)

**Files:**
- Test: All suites across packages & apps

- [ ] **Step 1: Jalankan seluruh test monorepo**

```bash
pnpm test
```

- [ ] **Step 2: Jalankan build seluruh monorepo**

```bash
pnpm build
```

- [ ] **Step 3: Build & restart container Docker worker dan web**

```bash
docker compose up -d --build worker web
```

- [ ] **Step 4: Cek status kesehatan container**

```bash
docker compose ps
```

---

### Task 5: Sinkronisasi Dokumentasi & Obsidian Vault (DOC-1)

**Files:**
- Modify: `docs/knowledge/05-generate-library/Capabilities-And-Boundaries.md`
- Modify: `docs/knowledge/05-generate-library/RCA-And-Pitfalls.md`
- Create: `docs/rca/RCA-2026-11-08-siray-timeout-and-moderation.md`

- [ ] **Step 1: Tulis RCA doc lengkap di `docs/rca/RCA-2026-11-08-siray-timeout-and-moderation.md`**

Mencatat investigasi request IDs Siray, alasan race condition 90s vs 120s, mitigasi timeout 300s, adaptive backoff polling, serta klasifikasi moderasi `W002`.

- [ ] **Step 2: Perbarui Obsidian Vault generate-library**

Catat batas timeout baru (300 detik) dan parameter adaptive backoff polling.

- [ ] **Step 3: Commit perubahan dokumentasi**

```bash
git add docs/
git commit -m "docs: sync RCA and Obsidian Vault for 300s timeout and moderation classification"
```
