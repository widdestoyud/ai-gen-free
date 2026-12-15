# Merge `main` ke `revamp_prompt_box` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bawa seluruh perubahan `main` (51 commit, sampai `648df8e`) ke branch `revamp_prompt_box` tanpa menghilangkan fitur branch ini (Template Gallery, videoDuration/videoResolution), sehingga kedua sisi tetap terupdate dan `docker compose up --build` berjalan untuk testing lokal.

**Architecture:** Merge `main` ke branch dengan `--no-ff --no-commit`, selesaikan konflik per file dengan aturan "gabungkan kedua sisi" (keduanya dipertahankan), verifikasi lewat test per paket dan build Docker, lalu commit merge hanya setelah user setuju. `docker-compose.yml` yang belum di-commit di-stash sebelum merge dan di-pop sesudahnya.

**Tech Stack:** git, pnpm workspace (Next.js `apps/web`, Fastify `apps/api`, worker BullMQ `apps/worker`), Docker Compose, `node --test` / `tsx --test`.

**Spec:** Tidak ada dokumen spec terpisah; keputusan ada di bagian "Keputusan yang dikunci" di bawah.

## Global Constraints

- Jangan commit atau push tanpa persetujuan user (aturan sesi).
- Jangan menimpa ADR yang sudah terkunci di `docs/adr/`; ADR baru menggunakan nomor berikutnya.
- Jangan menghapus fitur dari branch atau dari `main` untuk menyelesaikan konflik.
- UI tetap memakai Mantine, tanpa `style={{ … }}` pada komponen baru (`CLAUDE.md`).
- Perubahan `docker-compose.yml` lokal (port/env) tidak ikut ter-commit kecuali user memintanya.

## Keputusan yang dikunci

Diambil dari saran yang sudah diajukan; ubah hanya bila user meminta.

1. **ADR:** ADR `0019` di `main` (CTA Spicy saat W002) tetap `0019`. Galeri template dari branch dipindah ke `docs/adr/0020-template-gallery.md`, dan semua referensi "ADR 0019" di kode branch yang merujuk galeri template diganti ke `0020`.
2. **Fitur coexist:** Template Gallery tetap ada di panel templates. CTA Spicy (`SpicyCtaAlert`) dan `SpicyFilterPill` dari `main` tetap ada di area stage/pill. Tidak ada fitur yang dibuang.
3. **`generate-icons.tsx`:** file dihapus (ikuti `main`) bila tidak ada import dari branch setelah merge; bila masih dipakai, pertahankan file dan jangan hapus.

## File Map

| File | Aksi | Sumber penyelesaian |
|---|---|---|
| `package.json`, `apps/api/package.json`, `apps/worker/package.json`, `apps/web/package.json` | Modify (konflik `scripts.test`) | Gabungkan daftar test kedua sisi, tanpa duplikat |
| `apps/web/lib/api-mapping.ts` | Modify (konflik) | Pertahankan blok template (branch) dan blok showcase/legal/promote (main) |
| `docs/adr/README.md` | Modify (konflik) | Tabel berisi `0018`, `0019` (spicy, main), dan `0020` (galeri template, branch) |
| `docs/adr/0020-template-gallery.md` | Create (rename dari ADR 0019 branch) | Isi tetap, nomor diganti |
| `apps/web/components/admin-workspace.tsx` | Modify (konflik) | Pertahankan ikon dan nav dari kedua sisi; nav admin = gabungan item `main` + `templates` |
| `apps/web/hooks/use-generate-studio.ts` | Modify (3 konflik) | Import: gabung `template-apply` dan `spicy-activation`. State `spicyFilter` ambil inisialisasi dari `main` (`getStoredStudioConfig`) dengan `hasDob` dari branch. Sinkronisasi `userStatusQuery` memakai `effectiveSpicyFilter` (main) dan `setHasDob` (branch) |
| `apps/web/views/app/generate/components/generate-studio.tsx` | Modify (5 konflik) | Import: gabung `SpicyConsentModal`, `SpicyCtaAlert`, `needsOverwriteConfirm`, `shouldOfferSpicyCta`. Panel templates (branch) tetap; stage default (main) dengan CTA Spicy tetap. Pill: `SpicyFilterPill` (main) dipakai di kedua tempat |
| `apps/web/views/app/generate/components/generate-skeleton.tsx` | Modify (3 konflik) | Ambil seluruhnya dari `main` (telemetri tunggu, progress message, library link); pertahankan perubahan branch yang tidak konflik |
| `apps/web/views/app/generate/components/generate-icons.tsx` | Delete (modify/delete) | Lihat keputusan 3 |

## Task 1: Siapkan state aman dan merge tanpa commit

**Files:**
- Modify: `docker-compose.yml` (stash saja, tidak diubah)
- Working tree: seluruh repo

**Interfaces:**
- Consumes: branch `revamp_prompt_box` bersih kecuali `docker-compose.yml`; `main` sudah ter-update lokal (`648df8e`).
- Produces: index dalam status merge konflik, `docker-compose.yml` tersimpan di stash.

- [ ] **Step 1: Pastikan `main` lokal sama dengan origin**

Run: `git fetch origin main:main && git rev-parse main origin/main`
Expected: dua hash sama (`648df8e…`).

- [ ] **Step 2: Stash perubahan `docker-compose.yml`**

Run: `git stash push -m "wip docker-compose before merge main" -- docker-compose.yml`
Expected: `Saved working directory and index state`.

- [ ] **Step 3: Merge tanpa commit**

Run: `git merge --no-commit --no-ff main`
Expected: "Automatic merge failed" dengan 10 file konflik (lihat File Map).

- [ ] **Step 4: Catat daftar konflik untuk verifikasi**

Run: `git diff --name-only --diff-filter=U`
Expected: 10 file sesuai File Map (`generate-icons.tsx` termasuk).

## Task 2: Selesaikan konflik konfigurasi dan dokumen

**Files:**
- Modify: `package.json`, `apps/api/package.json`, `apps/worker/package.json`, `apps/web/package.json`, `apps/web/lib/api-mapping.ts`, `docs/adr/README.md`
- Create: `docs/adr/0020-template-gallery.md`

**Interfaces:**
- Consumes: none
- Produces: nomor ADR `0020` dipakai oleh Task 4 (referensi di kode).

- [ ] **Step 1: Gabungkan daftar test di keempat `package.json`**

Ambil daftar file dari `HEAD` dan `main`, gabungkan tanpa duplikat, pertahankan urutan `HEAD` lalu tambahan dari `main`.
Contoh: di `apps/api/package.json`, `src/auth/spicy-source.test.ts` dan `src/activity/activity.test.ts` (dari main) ditambahkan.

- [ ] **Step 2: Pastikan JSON valid**

Run: `node -e "for (const f of ['package.json','apps/api/package.json','apps/worker/package.json','apps/web/package.json']) JSON.parse(require('fs').readFileSync(f,'utf8')); console.log('ok')"`
Expected: `ok`.

- [ ] **Step 3: Gabungkan blok di `apps/web/lib/api-mapping.ts`**

Pertahankan blok template (HEAD) dan blok showcase/legal/promote (main) berurutan. Jangan ada rute yang hilang.

- [ ] **Step 4: Selesaikan `docs/adr/README.md`**

Tabel memuat baris `0018`, `0019` (spicy, dari main), dan `0020` (galeri template, dari HEAD dengan nomor diganti).

- [ ] **Step 5: Pindahkan ADR galeri template**

Ambil `docs/adr/0019-template-gallery.md` dari `HEAD` (`git show HEAD:docs/adr/0019-template-gallery.md`), simpan sebagai `docs/adr/0020-template-gallery.md`, ubah judul dan header nomor. Pastikan `docs/adr/0019-spicy-cta-on-moderation-failure.md` (dari main) ada.

- [ ] **Step 6: Cari referensi ADR 0019 yang salah**

Run: `git grep -n "ADR 0019\|adr/0019" -- apps packages docs ':!*.tsbuildinfo'`
Expected: referensi galeri template memakai `0020`; referensi spicy tetap `0019`. Perbaiki yang keliru.

- [ ] **Step 7: Tandai file selesai**

Run: `git add package.json apps/api/package.json apps/worker/package.json apps/web/package.json apps/web/lib/api-mapping.ts docs/adr/README.md docs/adr/0020-template-gallery.md`
Expected: tidak ada error.

## Task 3: Selesaikan konflik komponen admin dan generate-icons

**Files:**
- Modify: `apps/web/components/admin-workspace.tsx`
- Delete: `apps/web/views/app/generate/components/generate-icons.tsx` (jika tidak dipakai)

**Interfaces:**
- Consumes: none
- Produces: `admin-workspace.tsx` dengan `adminNav` gabungan; tidak ada import ke `generate-icons` bila dihapus.

- [ ] **Step 1: Cek pemakaian `generate-icons`**

Run: `git grep -n "generate-icons" -- apps ':!*.tsbuildinfo'`
Expected: bila tidak ada import dari file lain selain file itu sendiri, lanjut hapus. Bila ada import, pertahankan file (jalankan `git add` pada versi HEAD) dan catat di laporan.

- [ ] **Step 2: Hapus `generate-icons.tsx` (jika Step 1 kosong)**

Run: `git rm apps/web/views/app/generate/components/generate-icons.tsx`
Expected: file terhapus dari index.

- [ ] **Step 3: Gabungkan ikon dan `adminNav` di `admin-workspace.tsx`**

Pertahankan semua fungsi ikon dari HEAD (`InboxIcon`, `CpuIcon`, `PackageIcon`, `PhotoIcon`, `SlidersIcon`, `UsersIcon`, `ActivityIcon`, `ExternalLinkIcon`, `ShieldCheckIcon`, `LogoutNavIcon`) dan dari main, tanpa duplikat nama. Item nav: semua item dari HEAD ditambah item baru dari main (legal, showcase, support bila ada). Urutan: HEAD dulu, main di akhir.

- [ ] **Step 4: Tandai selesai**

Run: `git add apps/web/components/admin-workspace.tsx`
Expected: tidak ada marker `<<<<<<<` di file: `git grep -n "^<<<<<<<\|^>>>>>>>" -- apps/web/components/admin-workspace.tsx` tidak mengeluarkan baris.

## Task 4: Selesaikan konflik use-generate-studio dan generate-studio

**Files:**
- Modify: `apps/web/hooks/use-generate-studio.ts`, `apps/web/views/app/generate/components/generate-studio.tsx`

**Interfaces:**
- Consumes: `spicy-activation.ts` (`effectiveSpicyFilter`, `isJobModelSpicy`, `shouldOfferSpicyCta`) dari main; `template-apply.ts` (`pickTemplateModelId`, `resequenceRefs`, `resolveTemplateStudioMode`, `resolveTemplateVideoConfig`, `templateToStudioRefs`, `needsOverwriteConfirm`) dari HEAD; `SpicyCtaAlert`, `SpicyFilterPill` dari main; `TemplateGallery` dari HEAD.
- Produces: hook yang mengekspos `spicyFilter`, `setSpicyFilter`, `switchToSpicy`, `hasDob`, `errorCode`, `failedModelIsSpicy`, `spicySwitchNotice`, `spicyModeEnabled`, plus `templateGallery`, `handleTryTemplate`, `handleAdultToggle`, `spicyConsent` (semua tetap diekspos).

- [ ] **Step 1: Gabungkan import di `use-generate-studio.ts`**

Satu blok import berisi semua simbol dari kedua sisi (lihat Interfaces).

- [ ] **Step 2: Gabungkan state dan sinkronisasi di `use-generate-studio.ts`**

State: `hasDob` (HEAD) dan `spicyFilter` dengan inisialisasi `getStoredStudioConfig` (main). Di sinkronisasi `userStatusQuery`: `setSpicyModeEnabled`, `setHasDob` (bila `dateOfBirth !== undefined`), dan `setSpicyFilterState((prev) => effectiveSpicyFilter(prev, enabled))` (main).

- [ ] **Step 3: Gabungkan import di `generate-studio.tsx`**

Import: `SpicyConsentModal` (HEAD), `SpicyCtaAlert` (main), `needsOverwriteConfirm` (HEAD), `shouldOfferSpicyCta` (main).

- [ ] **Step 4: Gabungkan area stage di `generate-studio.tsx`**

Area templates tetap `TemplateGallery` (HEAD) saat `templatesPanel` aktif. Area stage default memakai blok `ctrl.error` dan `SpicyCtaAlert` (main), `spicySwitchNotice`, `cooldownUntil`, dan `EmptyState` dari main. Jangan menduplikasi `EmptyState`.

- [ ] **Step 5: Gabungkan pill spicy**

Gunakan `SpicyFilterPill` (main) di kedua lokasi (desktop line 422-an dan mobile line 690-an). Jangan ada dua pill terpisah. `effectiveSpicyEnabled` tetap dipakai sebagai syarat tampil bila komponen memerlukannya; bila `SpicyFilterPill` sudah menangani `spicyModeEnabled`, hapus blok `effectiveSpicyEnabled ? … : null` dari HEAD.

- [ ] **Step 6: Tandai selesai**

Run: `git add apps/web/hooks/use-generate-studio.ts apps/web/views/app/generate/components/generate-studio.tsx`
Expected: `git grep -n "^<<<<<<<\|^=======\|^>>>>>>>" -- apps/web/hooks apps/web/views` kosong.

## Task 5: Selesaikan skeleton dan sisa konflik

**Files:**
- Modify: `apps/web/views/app/generate/components/generate-skeleton.tsx`

**Interfaces:**
- Consumes: `formatElapsedTime`, `getEngineStageText`, `getProgressMessage`, `getProgressStageKey` dari `apps/web/lib/progress-messages.ts` (main); `AppLink` (main).
- Produces: skeleton dengan telemetri tunggu.

- [ ] **Step 1: Ambil versi `main` untuk skeleton**

Run: `git checkout --theirs apps/web/views/app/generate/components/generate-skeleton.tsx`
Expected: file berisi import dari `main`. Bila perubahan branch lain pada skeleton (di luar blok konflik) hilang, pulihkan dengan `git show HEAD:apps/web/views/app/generate/components/generate-skeleton.tsx` dan bandingkan.

- [ ] **Step 2: Cek perubahan branch di skeleton yang tidak konflik**

Run: `git diff main...HEAD -- apps/web/views/app/generate/components/generate-skeleton.tsx`
Expected: bila ada perubahan dari branch, terapkan ulang di atas versi main. Bila tidak ada, lanjut.

- [ ] **Step 3: Tandai selesai**

Run: `git add apps/web/views/app/generate/components/generate-skeleton.tsx`

## Task 6: Verifikasi sebelum commit

**Files:**
- Test: semua test di `package.json` per paket.

**Interfaces:**
- Consumes: hasil Task 1-5.
- Produces: laporan hasil test dan build.

- [ ] **Step 1: Pastikan tidak ada konflik tersisa**

Run: `git diff --name-only --diff-filter=U` dan `git grep -n "^<<<<<<<\|^>>>>>>>" -- ':!*.tsbuildinfo' ':!pnpm-lock.yaml'`
Expected: keduanya kosong.

- [ ] **Step 2: Install dependency bila `package.json` berubah**

Run: `pnpm install`
Expected: selesai tanpa error. Lockfile bisa berubah; catat untuk review.

- [ ] **Step 3: Jalankan test per paket**

Run: `pnpm -C apps/api test`, `pnpm -C apps/worker test`, `pnpm -C apps/web test`
Expected: semua lulus. Bila ada yang gagal, perbaiki dengan merujuk ke sisi yang benar (HEAD atau main), jangan menghapus test.

- [ ] **Step 4: Build dan jalankan Docker**

Run: `docker compose up --build -d`
Expected: web, api, worker healthy; `http://localhost:3001` dan `http://localhost:4001/api/health` HTTP 200.

- [ ] **Step 5: Smoke test fitur**

Buka `http://localhost:3001/app/generate`: Template Gallery tampil, dan pill spicy / CTA muncul saat error moderasi (model standar).

## Task 7: Commit dan pulihkan stash (hanya setelah user setuju)

**Files:**
- Git index dan `docker-compose.yml`

**Interfaces:**
- Consumes: hasil Task 6.

- [ ] **Step 1: Tanyakan persetujuan commit ke user dengan ringkasan konflik dan hasil test**

- [ ] **Step 2: Commit merge (bila disetujui)**

Run: `git commit -m "merge: sync main into revamp_prompt_box"` dengan trailer `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

- [ ] **Step 3: Pulihkan perubahan `docker-compose.yml`**

Run: `git stash pop`
Expected: `docker-compose.yml` kembali termodifikasi; stash dibuang.

## Self-Review

- **Cakupan:** semua 10 file konflik ada di File Map dan Task 2-5. Fitur branch (Template Gallery, videoDuration/videoResolution) dan fitur main (spicy CTA, pill, telemetri tunggu, admin legal/showcase) dipertahankan.
- **Konsistensi tipe:** nama simbol di Interfaces cocok dengan file sumber (`effectiveSpicyFilter`, `shouldOfferSpicyCta`, `SpicyCtaAlert`, `SpicyFilterPill`, `TemplateGallery`).
- **Keputusan:** ADR `0020`, fitur coexist, dan `generate-icons` ditandai sebagai keputusan yang bisa diubah user.
- **Risiko terbuka:** nama persis `SpicyFilterPill` dan `getStoredStudioConfig` harus dikonfirmasi saat eksekusi (`git show main:apps/web/...`). Test per paket belum diketahui hasilnya; plan tidak menjamin lulus.
