# I2I Violation → Spicy CTA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pelanggan yang prompt i2i-nya ditolak moderasi (W002) di mode Standar tahu bahwa konten longgar (18+) harus memakai mode Spicy, dan bisa mengaktifkannya langsung dari studio — sehingga churn pasca-violation turun.

**Architecture:** Satu flow aktivasi Spicy dipusatkan di hook bersama `useSpicyActivation` (diekstrak dari `use-account-settings.ts`), dipakai oleh tiga pintu masuk: Profil, CTA di pesan error W002, dan pill Spicy terkunci di studio. Keputusan "tampilkan CTA atau tidak" adalah fungsi murni di `apps/web/lib/`. API hanya menambah field opsional `spicyModeSource` yang dicatat di metadata `UserActivityLog`. Tidak ada perubahan skema DB, tidak ada sub-kode error, worker tidak diubah.

**Tech Stack:** Next.js + Mantine + next-intl (`apps/web`), Fastify (`apps/api`), `tsx --test` (node:test).

**Spec:** keputusan sesi grilling 2026-12-13, dituangkan di Task 1 (`docs/research/2026-12-13-i2i-violation-spicy.md`) dan Task 2 (ADR 0019).

## Prioritas

| Prioritas | Task | Alasan |
|---|---|---|
| **P0** | 1. Dokumen riset + baseline metrik | Baseline harus diambil **sebelum** rilis, kalau tidak evaluasi before/after 14 hari mustahil. |
| **P0** | 2. Draft ADR 0019 | ADR terkunci; perubahan alur wajib ADR baru sebelum kode. |
| **P1** | 3. Fungsi murni aktivasi & CTA (`lib/spicy-activation.ts`) | Fondasi tanpa UI, mudah di-test. |
| **P1** | 4. Hook bersama `useSpicyActivation` + refactor Profil | Syarat "satu kode, tidak redundan" sebelum dipakai dua pintu baru. |
| **P1** | 5. CTA Spicy di pesan error W002 studio | **Quick win terbesar**: tepat di momen user gagal & hampir churn. |
| **P2** | 6. API `spicyModeSource` di activity log | Atribusi untuk evaluasi; tanpa ini CTA tetap jalan. |
| **P2** | 7. Pill Spicy terkunci di studio | Pencegahan sebelum gagal; dampak lebih kecil dari CTA. |
| **P3** | 8. Evaluasi 14 hari pasca-rilis | Dijalankan setelah rilis, memakai query dari Task 1. |
| **Follow-up** | Kategori minor tanpa CTA | Ditunda sampai taksonomi log cukup (dicatat di ADR). |

## Global Constraints

- UI = Mantine. Dilarang `style={{ … }}`. Komponen di `apps/web/components/`, helper di `apps/web/lib/`.
- Payload aksi hanya JSON body (ADR 0016) — `spicyModeSource` dikirim di body `PATCH /api/customer/profile`.
- Endpoint/UI publik DILARANG menyebut nama model/provider upstream; copy hanya memakai "Standar" / "Spicy".
- Dilarang polling/interval; setelah aktivasi gunakan `queryClient.invalidateQueries` seperti flow eksisting.
- Tidak ada migrasi Prisma; tidak ada kode error baru; `packages/core/src/job-messages.ts` tidak diubah.
- Copy CTA wajib memuat penegasan: khusus konten dewasa 18+, konten anak di bawah umur dilarang di semua mode.
- Semua teks baru masuk `apps/web/messages/id.json` dan `en.json` (namespace `generate`).
- Probe ke upstream (jika ada) wajib prefix `[TEST:DEV]`.

## Review Focus

1. W002 terjadi saat user **sudah** di mode Spicy → tidak boleh ada CTA, pesan lama (test di Task 3).
2. User belum isi tanggal lahir menekan CTA → diarahkan ke `/app/profile`, bukan error diam (test di Task 3).
3. User sudah pernah consent (`spicyModeAcceptedAt` terisi) tapi Spicy off → langsung aktif tanpa modal (test di Task 3).
4. `spicyModeSource` berisi nilai sembarang (`"<script>"`, angka) → diabaikan, tidak masuk metadata (test di Task 6).
5. Error non-W002 (W003/W004) → tidak ada CTA (test di Task 3).

---

### Task 1 (P0): Dokumen riset + baseline

**Files:**
- Create: `docs/research/2026-12-13-i2i-violation-spicy.md`

- [ ] **Step 1: Tulis dokumen** dengan bagian: Latar belakang; Temuan flow (pill Spicy tersembunyi `generate-studio.tsx:214,473`, pesan W002 tanpa CTA `job-messages.ts:4-5` & `lib/job-status.ts:11-12`, tidak ada pre-flight `jobs/service.ts:761-771`, poin selalu di-release `process-job.ts:440`); Studi kasus anonim (all-time sejak 2026-09-09, disebut anekdotal: 19 user, 28 job i2i, 5 W002 semuanya di `i2i-standard`, 0 W002 di spicy dari 19 job, 2 user kena W002 keduanya spicy off, median saldo 475); Taksonomi respons `logs/siray` (hitungan per pola: `moderation_blocked` generik, `safety_violations=[sexual]`, pesan Azure, `ContentPolicyViolation`) — tanpa teks prompt, request id, atau email; Keputusan (ringkas dari ADR); Metrik & query evaluasi.
- [ ] **Step 2: Tulis query read-only** (SQL di dokumen) untuk: (a) churn pasca-violation = user saldo > 0 dengan ≥2 W002 berturut-turut di i2i lalu tanpa job ≥7 hari; (b) success rate 3 percobaan i2i pertama per user, split `ModelCatalog.isSpicy`; (c) aktivasi Spicy per `metadata->>'spicyModeSource'` dari `UserActivityLog` `action='profile.updated'`.
- [ ] **Step 3: Jalankan query (a) dan (b) sekarang** dalam transaksi `SET TRANSACTION READ ONLY`, catat hasilnya sebagai **baseline bertanggal 2026-12-13** di dokumen.
- [ ] **Step 4: Commit** — `docs(research): i2i violation & spicy discoverability baseline`

### Task 2 (P0): Draft ADR 0019

**Files:**
- Create: `docs/adr/0019-spicy-cta-on-moderation-failure.md` (ikuti format ADR yang ada, status `Proposed`)
- Modify: `docs/adr/README.md` (tambah baris indeks)

- [ ] **Step 1: Tulis ADR** — Konteks (rujuk dokumen riset); Keputusan: (1) W002 di model non-spicy → pesan lama + info tambahan & CTA Spicy; (2) W002 di model spicy → pesan lama; (3) pill Spicy terkunci untuk user Spicy off; (4) satu flow aktivasi untuk semua pintu masuk; (5) `spicyModeSource` ∈ `error_cta | studio_pill | profile` di metadata activity log; (6) tanpa perubahan skema & tanpa kategori violation. Konsekuensi: kasus minor di mode Standar sementara tetap melihat CTA (dimitigasi copy 18+/larangan minor); **follow-up wajib**: kategori minor → pesan tegas tanpa CTA + review admin di semua mode, setelah taksonomi log cukup. Evaluasi: before/after 14 hari.
- [ ] **Step 2: Commit** — `docs(adr): 0019 spicy CTA on moderation failure (proposed)`

### Task 3 (P1): Fungsi murni aktivasi & CTA

**Files:**
- Create: `apps/web/lib/spicy-activation.ts`
- Test: `apps/web/lib/spicy-activation.test.ts`
- Modify: `package.json` root (tambahkan test file ke script `test`)

**Interfaces:**
- Produces:
  - `type SpicySource = "error_cta" | "studio_pill" | "profile"`
  - `type SpicyProfileState = { dateOfBirth: string | null; spicyModeAcceptedAt: string | null; spicyModeEnabled: boolean }`
  - `type SpicyActivationStep = "already_enabled" | "redirect_profile" | "open_consent" | "enable_direct"`
  - `resolveSpicyActivationStep(p: SpicyProfileState): SpicyActivationStep`
  - `shouldOfferSpicyCta(input: { errorCode: string | null | undefined; modelIsSpicy: boolean }): boolean`

- [ ] **Step 1: Tulis test gagal**

```ts
test("resolveSpicyActivationStep", () => {
  assert.equal(resolveSpicyActivationStep({ dateOfBirth: null, spicyModeAcceptedAt: null, spicyModeEnabled: false }), "redirect_profile");
  assert.equal(resolveSpicyActivationStep({ dateOfBirth: "1990-01-01", spicyModeAcceptedAt: null, spicyModeEnabled: false }), "open_consent");
  assert.equal(resolveSpicyActivationStep({ dateOfBirth: "1990-01-01", spicyModeAcceptedAt: "2026-11-01T00:00:00Z", spicyModeEnabled: false }), "enable_direct");
  assert.equal(resolveSpicyActivationStep({ dateOfBirth: "1990-01-01", spicyModeAcceptedAt: "2026-11-01T00:00:00Z", spicyModeEnabled: true }), "already_enabled");
});
test("shouldOfferSpicyCta", () => {
  assert.equal(shouldOfferSpicyCta({ errorCode: "W002", modelIsSpicy: false }), true);
  assert.equal(shouldOfferSpicyCta({ errorCode: "PROVIDER_POLICY", modelIsSpicy: false }), true);
  assert.equal(shouldOfferSpicyCta({ errorCode: "W002", modelIsSpicy: true }), false);
  assert.equal(shouldOfferSpicyCta({ errorCode: "W003", modelIsSpicy: false }), false);
  assert.equal(shouldOfferSpicyCta({ errorCode: null, modelIsSpicy: false }), false);
});
```

- [ ] **Step 2: Jalankan** `pnpm exec tsx --test apps/web/lib/spicy-activation.test.ts` → FAIL (module not found)
- [ ] **Step 3: Implementasi** kedua fungsi. Urutan cek `resolveSpicyActivationStep`: enabled → accepted → dob → consent (sama dengan `toggleSpicyMode` di `use-account-settings.ts:460-469`). Kode policy = `W002` dan `PROVIDER_POLICY`.
- [ ] **Step 4: Jalankan ulang** → PASS
- [ ] **Step 5: Commit** — `feat(web): spicy activation & CTA decision helpers`

### Task 4 (P1): Hook bersama `useSpicyActivation` + refactor Profil

**Files:**
- Create: `apps/web/hooks/use-spicy-activation.ts`
- Modify: `apps/web/hooks/use-account-settings.ts:171-180,460-528,556-561` (hapus logika spicy lokal, delegasikan ke hook)
- Modify: `apps/web/views/app/profile/components/account-settings.tsx:658-700` (bila prop berubah)

**Interfaces:**
- Consumes: `resolveSpicyActivationStep`, `SpicySource` (Task 3)
- Produces: `useSpicyActivation(source: SpicySource): { requestActivation(): Promise<SpicyActivationStep>; disable(): Promise<boolean>; consentModalProps: SpicyConsentModalProps; saving: boolean; error: string | null }`
  - Membaca profil via `queryKeys.customerProfile()` (GET `/api/customer/profile`).
  - `redirect_profile` → `router.push("/app/profile")` (dari Profil: set error lama "Silakan isi tanggal lahir…" alih-alih redirect).
  - `open_consent` → buka modal; konfirmasi → PATCH `{ spicyModeEnabled: true, spicyModeSource: source }`.
  - `enable_direct` → PATCH langsung dengan body yang sama.
  - Sukses → update cache `userStatus()` + invalidasi `userStatus()` & `customerProfile()` (persis flow eksisting).

- [ ] **Step 1: Ekstrak hook**, pindahkan state & request dari `use-account-settings.ts` tanpa mengubah perilaku Profil (source = `"profile"`).
- [ ] **Step 2: Verifikasi** `pnpm --filter @ai-gen-free/web exec tsc --noEmit` → 0 error; `pnpm test` → semua PASS.
- [ ] **Step 3: Verifikasi manual** di Profil: aktifkan (modal muncul untuk user baru), nonaktifkan, aktifkan ulang (tanpa modal), user tanpa DOB → pesan error lama.
- [ ] **Step 4: Commit** — `refactor(web): extract shared useSpicyActivation hook`

### Task 5 (P1): CTA Spicy di pesan error W002 studio

**Files:**
- Create: `apps/web/components/spicy-cta-alert.tsx` (Mantine `Alert` + `Button`, render `SpicyConsentModal`)
- Modify: `apps/web/hooks/use-generate-studio.ts` (ekspos `failedModelIsSpicy: boolean` dari model job yang gagal: lookup `models.find(m => m.id === job.modelId)?.isSpicy ?? false`)
- Modify: `apps/web/views/app/generate/components/generate-studio.tsx:184-191`
- Modify: `apps/web/messages/id.json`, `apps/web/messages/en.json` (namespace `generate.spicy_cta.*`)

**Interfaces:**
- Consumes: `shouldOfferSpicyCta` (Task 3), `useSpicyActivation("error_cta")` (Task 4), `ctrl.setSpicyFilter` (eksisting)
- Produces: `<SpicyCtaAlert onActivated={() => void} />`

Copy (id):
- `generate.spicy_cta.hint`: "Prompt atau gambar Anda kemungkinan memuat konten dewasa yang tidak didukung mode Standar. Untuk prompt yang lebih longgar, gunakan mode Spicy (18+)."
- `generate.spicy_cta.button`: "Gunakan Mode Spicy"
- `generate.spicy_cta.notice`: "Khusus konten dewasa 18+. Konten yang melibatkan anak di bawah umur dilarang di semua mode."

- [ ] **Step 1: Render** `ErrorAlert` lama tetap tampil; di bawahnya `SpicyCtaAlert` hanya bila `shouldOfferSpicyCta({ errorCode: ctrl.errorCode, modelIsSpicy: ctrl.failedModelIsSpicy })`.
- [ ] **Step 2: `onActivated`** → `ctrl.setSpicyFilter("spicy")`; prompt & gambar input tidak di-reset; user klik Generate sendiri (tidak ada auto-retry). Bila step `already_enabled` → langsung `setSpicyFilter("spicy")`.
- [ ] **Step 3: Verifikasi** `tsc --noEmit` 0 error; `grep -n 'style={{' apps/web/components/spicy-cta-alert.tsx` kosong.
- [ ] **Step 4: Verifikasi manual** (mock job gagal `errorCode=W002` di model standar): CTA muncul; di model spicy: tidak muncul; W003: tidak muncul; user tanpa DOB → pindah ke `/app/profile`.
- [ ] **Step 5: Commit** — `feat(web): suggest spicy mode on moderation failure`

### Task 6 (P2): API `spicyModeSource`

**Files:**
- Create: `apps/api/src/auth/spicy-source.ts`
- Test: `apps/api/src/auth/spicy-source.test.ts`
- Modify: `apps/api/src/routes/auth.ts:396,425` (tipe body + properti schema `spicyModeSource: { type: "string" }`)
- Modify: `apps/api/src/auth/service.ts:1116,1300-1307` (terima `spicyModeSource`; bila `updateData.spicyModeEnabled` ada, tambahkan `spicyModeSource` ke `metadata`)
- Modify: `apps/api/package.json` & root `package.json` (daftarkan test)
- Modify: `postman/ai-gen-free.postman_collection.json` (contoh body PATCH profile)

**Interfaces:**
- Produces: `parseSpicySource(value: unknown): "error_cta" | "studio_pill" | "profile" | undefined`

- [ ] **Step 1: Test gagal**

```ts
test("parseSpicySource", () => {
  assert.equal(parseSpicySource("error_cta"), "error_cta");
  assert.equal(parseSpicySource("studio_pill"), "studio_pill");
  assert.equal(parseSpicySource("profile"), "profile");
  assert.equal(parseSpicySource("<script>"), undefined);
  assert.equal(parseSpicySource(42), undefined);
  assert.equal(parseSpicySource(undefined), undefined);
});
```

- [ ] **Step 2: Jalankan** `pnpm --filter @ai-gen-free/api exec tsx --test src/auth/spicy-source.test.ts` → FAIL
- [ ] **Step 3: Implementasi** + wiring di service (metadata hanya ditambah saat `spicyModeEnabled` berubah; nilai tak valid diabaikan, request tidak gagal).
- [ ] **Step 4: Jalankan** test file + `pnpm --filter @ai-gen-free/api test` → PASS
- [ ] **Step 5: Commit** — `feat(api): record spicy activation source in activity log`

### Task 7 (P2): Pill Spicy terkunci di studio

**Files:**
- Modify: `apps/web/views/app/generate/components/generate-studio.tsx:214-230,473-490` (kedua render pill: mobile & desktop — ekstrak ke satu komponen)
- Create: `apps/web/components/spicy-filter-pill.tsx`
- Modify: `apps/web/messages/id.json`, `en.json` (`generate.spicy_locked_tooltip`: "Untuk prompt lebih longgar (18+). Klik untuk mengaktifkan.")

**Interfaces:**
- Consumes: `useSpicyActivation("studio_pill")` (Task 4)
- Produces: `<SpicyFilterPill spicyModeEnabled filter onChange />` — bila `spicyModeEnabled=false`, tombol Spicy tampil dengan ikon gembok + Mantine `Tooltip`; klik → `requestActivation()`, sukses → `onChange("spicy")`.

- [ ] **Step 1: Ekstrak** dua blok pill duplikat menjadi `SpicyFilterPill` (perilaku user Spicy-on tidak berubah).
- [ ] **Step 2: Tambah state terkunci** untuk user Spicy-off.
- [ ] **Step 3: Verifikasi** `tsc --noEmit` 0 error, tidak ada `style={{`; manual: user off melihat pill terkunci + tooltip, klik → flow sama dengan CTA (modal / redirect profil); user on: tidak berubah.
- [ ] **Step 4: Commit** — `feat(web): locked spicy pill with activation flow in studio`

### Task 8 (P3): Evaluasi 14 hari pasca-rilis

**Files:**
- Modify: `docs/research/2026-12-13-i2i-violation-spicy.md` (bagian "Hasil evaluasi")

- [ ] **Step 1: Catat tanggal rilis** di dokumen; jadwalkan evaluasi = rilis + 14 hari.
- [ ] **Step 2: Jalankan query (a)(b)(c)** Task 1 (read-only) untuk jendela 14 hari pasca-rilis; bandingkan dengan baseline; tandai bila sampel < 10 user sebagai anekdotal.
- [ ] **Step 3: Ringkas temuan taksonomi** baru dari `logs/siray` dan putuskan apakah follow-up kategori minor sudah bisa dikerjakan.
- [ ] **Step 4: Commit** — `docs(research): 14-day evaluation of spicy CTA`
