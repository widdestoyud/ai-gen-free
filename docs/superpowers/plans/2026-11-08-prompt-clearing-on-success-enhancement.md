# Prompt Clearing on Success & Preservation on Failure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mengoptimalkan pengalaman pengetikan prompt di studio generate (`/app/generate`): mengosongkan teks prompt dan lampiran referensi gambar (`selectedRefs`) hanya saat generasi sukses (`succeeded`), mempertahankan prompt dan referensi secara utuh saat generasi gagal (`failed`/`canceled`) agar pengguna tidak perlu mengetik ulang, serta mengunci textarea saat proses generate sedang berjalan.

**Architecture:**
1. **Controller Layer (`apps/web/hooks/use-generate-studio.ts`)**:
   - Menambahkan reset prompt (`setPrompt("")`) dan reset referensi (`setSelectedRefs([])`) pada cabang eksekusi status `succeeded` (baik di listener SSE `eventSource.onmessage` maupun di fungsi `checkJobFallback`).
   - Menjamin cabang eksekusi status `failed` / `canceled` **TIDAK** menyentuh `prompt` dan `selectedRefs`.
2. **Presentation Layer (`apps/web/views/app/generate/components/generate-studio.tsx`)**:
   - Mengunci input textarea selama proses inferensi berlangsung dengan mengikat prop `disabled={isMagicPromptLoading || ctrl.isGenerating}`.
3. **Knowledge Vault Sync**:
   - Mencatat invariant perilaku prompt ini ke Obsidian Vault di `docs/knowledge/05-generate-library/Capabilities-And-Boundaries.md`.

**Tech Stack:** Next.js 15, React 19, Mantine 8, TypeScript, Node.js Native Test Runner.

**Spec:** Kesepakatan wawancara desain `/grill-me` sesi 2026-11-08.

---

## Global Constraints

- **ADR 0013 Compliance**: Pemisahan tegas Controller (`useGenerateStudio`) dan Presentation (`generate-studio.tsx`).
- **ADR 0017 Compliance**: Komponen UI studio tetap terisolasi di `views/app/generate/components/` dan tidak menggunakan inline style `style={{...}}`.
- **Zero Database Schema Change**: Dilarang mengubah `prisma/schema.prisma`.
- **Zero Backend API Contract Change**: Tidak ada perubahan pada endpoint `/api/generate` atau Fastify routes.

---

## Review Focus

1. **Prompt Cleared on Succeeded**: Saat SSE atau fallback mengembalikan `status: "succeeded"`, `prompt` menjadi `""` dan `selectedRefs` menjadi `[]`.
2. **Prompt Preserved on Failed**: Saat SSE atau fallback mengembalikan `status: "failed"` atau `"canceled"`, nilai `prompt` dan `selectedRefs` tetap sama persis seperti sebelum submit.
3. **Textarea Disabled while Generating**: Textarea tidak dapat diketik saat `ctrl.isGenerating === true`.
4. **Textarea Unlocked after Completion**: Textarea kembali aktif (`disabled === false`) segera setelah status selesai atau gagal.

---

### Task 1: Controller Hook Logic for Succeeded & Failed States (FE-1)

**Files:**
- Modify: `apps/web/hooks/use-generate-studio.ts:764-855`
- Test: `apps/web/lib/studio-prompt-state.test.ts`

**Interfaces:**
- `shouldClearStudioInputs(status: string): boolean`
- `useGenerateStudio` resets `prompt` & `selectedRefs` on `succeeded`.

- [ ] **Step 1: Tulis helper dan failing test di `apps/web/lib/studio-prompt-state.test.ts`**

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldClearStudioInputs } from "./studio-prompt-state.js";

test("shouldClearStudioInputs returns true only for succeeded status", () => {
  assert.equal(shouldClearStudioInputs("succeeded"), true);
  assert.equal(shouldClearStudioInputs("failed"), false);
  assert.equal(shouldClearStudioInputs("canceled"), false);
  assert.equal(shouldClearStudioInputs("running"), false);
  assert.equal(shouldClearStudioInputs("queued"), false);
});
```

- [ ] **Step 2: Jalankan test untuk memastikan test gagal (Red)**

```bash
pnpm tsx --test apps/web/lib/studio-prompt-state.test.ts
```

- [ ] **Step 3: Buat implementasi `apps/web/lib/studio-prompt-state.ts` dan hubungkan ke `use-generate-studio.ts`**

Implementasikan helper dan panggil di `use-generate-studio.ts`:
- Pada `data.status === "succeeded"`: `setPrompt(""); setSelectedRefs([]);`
- Pada SSE `payload.status === "succeeded"`: `setPrompt(""); setSelectedRefs([]);`

- [ ] **Step 4: Jalankan test untuk memastikan lulus (Green)**

```bash
pnpm tsx --test apps/web/lib/studio-prompt-state.test.ts
```

- [ ] **Step 5: Commit perubahan Task 1**

```bash
git add apps/web/
git commit -m "feat(web): clear prompt and refs on succeeded, preserve on failed in useGenerateStudio"
```

---

### Task 2: Presentation Textarea Disabled while Generating (FE-2)

**Files:**
- Modify: `apps/web/views/app/generate/components/generate-studio.tsx:396-404`

- [ ] **Step 1: Perbarui prop `disabled` pada Textarea di `generate-studio.tsx`**

Ubah dari:
```tsx
disabled={isMagicPromptLoading}
```
Menjadi:
```tsx
disabled={isMagicPromptLoading || ctrl.isGenerating}
```

- [ ] **Step 2: Jalankan build Next.js untuk memverifikasi tidak ada error typecheck/lint**

```bash
pnpm --filter @ai-gen-free/web build
```

- [ ] **Step 3: Commit perubahan Task 2**

```bash
git add apps/web/views/app/generate/components/generate-studio.tsx
git commit -m "feat(web): disable prompt textarea while generation is in progress"
```

---

### Task 3: Monorepo Verification & Deployment (QA-1)

**Files:**
- Test: Full monorepo suites

- [ ] **Step 1: Jalankan seluruh test suite monorepo**

```bash
pnpm test
```

- [ ] **Step 2: Re-deploy container web**

```bash
docker compose up -d --build web
```

- [ ] **Step 3: Verifikasi status container docker**

```bash
docker compose ps
```

---

### Task 4: Dokumentasi & Obsidian Vault Sync (DOC-1)

**Files:**
- Modify: `docs/knowledge/05-generate-library/Capabilities-And-Boundaries.md`

- [ ] **Step 1: Tambahkan invariant perilaku form prompt di Capabilities-And-Boundaries.md**
- [ ] **Step 2: Commit perubahan dokumentasi**

```bash
git add docs/
git commit -m "docs: sync prompt clearing on success behavior into Obsidian Vault"
```
