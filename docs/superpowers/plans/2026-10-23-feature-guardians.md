# Feature Guardians + SDLC Antigravity + Knowledge Vault — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membuat 5 guardian fitur dan 7 skill SDLC di Antigravity yang berkoordinasi lewat alur Guardian Sandwich, dengan basis pengetahuan Obsidian `docs/knowledge/` yang diekstrak dari kode aktual.

**Architecture:** Semua agen berupa skill Antigravity di `.agents/skills/`. Pintu masuk tunggal adalah `/sdlc-orchestrator`, yang memanggil guardian (Pre-Flight & Post-Flight advisory) dan spesialis SDLC sebagai subagent. Setiap skill tetap ringkas dan merujuk ke Vault untuk detailnya. Tidak ada kode produk yang diubah.

**Tech Stack:** Markdown + YAML frontmatter, Obsidian (wikilinks, Mermaid bawaan), skill Antigravity (`SKILL.md`), git worktree.

**Spec:** `docs/superpowers/specs/2026-10-23-feature-guardians-design.md` (keputusan D1–D15 dan aturan kepemilikan ada di sana; baca spec sebelum mengerjakan tugas mana pun).

## Global Constraints

- Repo utama: `/home/ubuntu/projects/ai-gen-free` (branch `main`, HEAD `cb5f3d9`, ada perubahan payment/wallet yang **belum di-commit** dan **tidak boleh disentuh**).
- Semua pekerjaan di worktree `/home/ubuntu/projects/ai-gen-free-guardians`, branch `docs/feature-guardians`, dibuat dari `main` HEAD.
- Dilarang mengubah `apps/`, `packages/`, `prisma/`, `postman/`, `docker-compose.yml`.
- Dilarang memindah atau menghapus file di `docs/domain/`, `docs/wiki/`, `docs/rca/`, `docs/adr/`, `docs/product/`, `docs/qa/`.
- Bahasa Indonesia; istilah teknis, nama file, path, dan kode tetap seperti aslinya.
- Satu commit per tugas, pesan `docs(guardians): <ringkas>` atau `chore(guardians): <ringkas>`.
- Script verifikasi **tidak di-commit** (D6). Script dijalankan dari path scratch:
  - `VE=/home/ubuntu/.gemini/antigravity-cli/brain/9432f2ea-fe7a-473a-a0c2-273da5e276e0/scratch/verify-evidence.sh`
  - `VC=/home/ubuntu/.gemini/antigravity-cli/brain/9432f2ea-fe7a-473a-a0c2-273da5e276e0/scratch/verify-coverage.sh`
- **Format bukti**: path relatif repo dalam backtick, dengan baris tunggal atau rentang: `` `apps/api/src/routes/payment.ts:112` `` atau `` `apps/web/hooks/use-payment.ts:40-88` ``. Setiap klaim faktual tentang kode di Vault wajib punya minimal satu bukti.
- **Format endpoint**: selalu dalam backtick, method dan path dipisah: `` `POST` `` `` `/api/invoices` `` → `` `/invoices` ``. FE path persis seperti di `apps/web/lib/api-mapping.ts`.
- **Format halaman**: route dalam backtick, persis sesuai folder `apps/web/app` (contoh `` `/app/order/success` ``, `` `/jobs/[id]` ``, `` `/` ``).
- **Nama fitur & folder Vault** (tetap):

  | feature | folder | guardian skill |
  |---|---|---|
  | home | `docs/knowledge/01-home/` | `guardian-home` |
  | auth | `docs/knowledge/02-auth/` | `guardian-auth` |
  | order | `docs/knowledge/03-order/` | `guardian-order` |
  | billing | `docs/knowledge/04-billing/` | `guardian-billing` |
  | generate | `docs/knowledge/05-generate-library/` | `guardian-generate` |

- **Lima dokumen per folder fitur** (nama file tetap): `Interview-JobDesk.md`, `Journey-Flow.md`, `Modules-And-Endpoints.md`, `Capabilities-And-Boundaries.md`, `RCA-And-Pitfalls.md`.
- **Frontmatter wajib** di setiap dokumen Vault:

  ```yaml
  ---
  feature: order            # home|auth|order|billing|generate|sdlc|index
  guardian: guardian-order  # atau "-" untuk index/sdlc
  doc_type: modules         # interview|journey|modules|boundaries|rca|moc|process|template
  source_commit: cb5f3d9    # commit kode yang dijadikan sumber ekstraksi
  updated: 2026-10-23
  tags: [guardian/order, doc/modules]
  ---
  ```

- **Nama artefak runtime** (dipakai skill, ditulis oleh agen saat SDLC berjalan, bukan di plan ini):
  - Guardian Brief: `docs/product/<unit-id>.guardian-brief.<feature>.md`
  - Guardian Review: `docs/qa/<unit-id>.guardian-review.<feature>.md`
  - RCA baru: `docs/rca/RCA-YYYY-MM-DD-<SLUG>.md` (mengikuti konvensi yang ada)
- **Nama skill SDLC** (tetap): `sdlc-orchestrator`, `sdlc-po`, `sdlc-sa`, `sdlc-be`, `sdlc-fe`, `sdlc-qa`, `sdlc-doc`.

## Review Focus

1. **Endpoint dengan pemilik berbeda per method**, misalnya `/api/invoices` (`POST` → order, `GET` → billing) dan mapping `ALL`. MOC wajib memisah per method; reviewer membuka MOC dan mencari baris `/api/invoices`. Pengecekannya di Task 2 Step 4.
2. **Alias FE yang banyak ke satu BE**, misalnya `/api/user/login`, `/api/customer/login`, dan route BFF khusus `/api/login`. Semua alias wajib tercantum dan dikelompokkan di bawah endpoint kanonik. Pengecekannya oleh `$VC` di setiap task fitur.
3. **Route BE-only yang tidak ada di `api-mapping.ts`**, misalnya `/auth/google`, `/chat/completions`, `/admin/register`, `/admin/customer/list`, `/customer/chat/sessions/:sessionId`, `/admin/model/:provider/list`, `/admin/users/:id/cooldown/reset`, `/webhook/midtrans`, `/customer/change-password`, `/customer/jobs/:jobId/events`, dan route `apps/telemetry`. Semuanya wajib tercantum di bagian "BE-only" pada Modules doc pemiliknya. Pengecekannya di Task 10 Step 2.
4. **Basis kode = HEAD `cb5f3d9`, bukan working copy `main`.** Perubahan payment/wallet yang belum di-commit tidak ikut terdokumentasi. Dokumen Order & Billing wajib memuat callout `> [!WARNING]` yang menyebut hal ini, dan `source_commit` wajib akurat. Pengecekannya di Task 5 & 6.
5. **Guardian terpicu langsung, bertentangan dengan D13.** `description` skill guardian dan spesialis SDLC wajib menyatakan bahwa skill hanya dipanggil oleh `sdlc-orchestrator`, dan isi skill wajib mengarahkan ulang permintaan langsung ke `/sdlc-orchestrator`. Pengecekannya di Task 8 & 9 (grep frasa wajib).

## Relay Protocol (estafet antar subagent)

Permintaan pemilik: jika subagent mati, baik karena batas konteks, restart server, maupun error, penerusnya wajib melanjutkan dari titik terakhir dengan pengetahuan yang sama, bukan mengulang dari awal. Aturan ini mengikat controller dan setiap implementer.

**Memori persisten.** Semuanya ada di disk di dalam worktree. Workspace SDD sudah di-gitignore lewat `.superpowers/`.

| File | Penulis | Isi |
|---|---|---|
| `<ws>/progress.md` | controller | Ledger SDD: status tiap task, BASE, agent id, ruling, relay. Baris kedua berisi blok "Cara melanjutkan". |
| `<ws>/task-N-report.md` | implementer | Laporan dan **checkpoint per step**. |
| `<ws>/knowledge-notes.md` | implementer (append-only) | Temuan tahan lama lintas task, misalnya lokasi file, konsumen endpoint, keanehan kode, dan keputusan kecil beserta alasannya. |
| git log branch `docs/feature-guardians` | implementer | Commit WIP per dokumen. |

`<ws>` adalah output `scripts/sdd-workspace` untuk plan ini.

**Kewajiban implementer** (ditambahkan ke setiap dispatch):
1. Mulai dengan membaca `<ws>/knowledge-notes.md` (jika ada) dan bagian `## Checkpoints` di report file. Jika sudah ada checkpoint, Anda adalah **penerus**: lanjutkan dari step pertama yang belum tercatat `DONE`. Jangan mengulang step yang sudah `DONE` kecuali verifikasinya gagal.
2. Setelah **setiap step** selesai, append ke report file:
   `### Checkpoint Task N Step M — DONE | file: <paths> | commit: <sha atau "uncommitted"> | catatan: <1–3 baris> | berikutnya: Step M+1`
3. Commit setiap dokumen begitu selesai dengan pesan `wip(guardians): task N step M <file>`. Commit akhir task tetap memakai pesan dari plan. Jangan biarkan pekerjaan lebih dari satu dokumen tanpa commit.
4. Setiap temuan yang berguna bagi task lain di-append ke `knowledge-notes.md` dengan format `- [Task N] <temuan> — bukti: `path:line``.
5. Jika merasa konteks hampir penuh, berhenti di batas step, tulis checkpoint, lalu kembalikan status `BLOCKED` dengan alasan `CONTEXT_HANDOFF at Step M`.

**Kewajiban controller:**
1. Setiap dispatch mencatat `Task N: dispatched <agent-id> (BASE <sha>)` di ledger.
2. Subagent dianggap mati jika ada notifikasi restart, error, tidak ada laporan setelah selesai, atau status `CONTEXT_HANDOFF`. Dalam kasus itu, catat `Task N: relay #k — predecessor <id> stopped at <checkpoint terakhir | none>; HEAD <sha>`, lalu dispatch penerus dengan model yang sama atau satu tingkat di atasnya. Prompt penerus: brief path, report path, `knowledge-notes.md`, `git log --oneline BASE..HEAD`, `git status --short`, dan perintah *"Anda penerus. Pertahankan file yang belum di-commit, verifikasi checkpoint terakhir, lalu lanjutkan."*
3. Jika controller sendiri ter-restart, sesi baru membaca `<ws>/progress.md` dan menjalankan blok "Cara melanjutkan". Task yang sudah `complete` tidak pernah di-dispatch ulang.
4. Relay bukan fix round dan tidak menambah hitungan 5 round review.

---

### Task 1: Worktree, branch, dan commit spec + plan

**Files:**
- Create (worktree): `/home/ubuntu/projects/ai-gen-free-guardians/`
- Create: `docs/superpowers/specs/2026-10-23-feature-guardians-design.md` (salin dari artefak)
- Create: `docs/superpowers/plans/2026-10-23-feature-guardians.md` (salin dari artefak)
- Modify: `.gitignore` (tambah di akhir file)

**Interfaces:**
- Produces: worktree dan branch tempat semua tugas berikutnya bekerja.

- [ ] **Step 1: Buat worktree**

```bash
cd /home/ubuntu/projects/ai-gen-free
git worktree add -b docs/feature-guardians ../ai-gen-free-guardians HEAD
```
Expected: `Preparing worktree (new branch 'docs/feature-guardians')`.

- [ ] **Step 2: Pastikan `main` tidak tersentuh**

Run: `cd /home/ubuntu/projects/ai-gen-free && git status --short | wc -l` sebelum dan sesudah Step 1.
Expected: angka sama (perubahan payment/wallet tetap di `main`, tidak ada di worktree: `cd ../ai-gen-free-guardians && git status --short` kosong).

- [ ] **Step 3: Salin spec & plan dari folder artefak**

Sumber: `/home/ubuntu/.gemini/antigravity-cli/brain/9432f2ea-fe7a-473a-a0c2-273da5e276e0/2026-10-23-feature-guardians-design.md` dan `.../2026-10-23-feature-guardians-plan.md`.

- [ ] **Step 4: Tambah baris di akhir `.gitignore`**

```
# Brainstorm visual companion
.superpowers/
# Obsidian: state lokal per pengguna
docs/knowledge/.obsidian/workspace*.json
docs/knowledge/.obsidian/cache
```

- [ ] **Step 5: Commit**

```bash
git add .gitignore docs/superpowers
git commit -m "docs(guardians): add design spec and implementation plan"
```

---

### Task 2: Kerangka Vault, MOC kepemilikan, template, dan dokumen proses

**Files:**
- Create: `docs/knowledge/.obsidian/app.json`, `docs/knowledge/.obsidian/core-plugins.json`
- Create: `docs/knowledge/00-MOC.md`
- Create: `docs/knowledge/90-sdlc/Guardian-Sandwich.md`
- Create: `docs/knowledge/_templates/Guardian-Brief.md`, `Guardian-Review.md`, `RCA.md`, `Interview-JobDesk.md`

**Interfaces:**
- Produces: `00-MOC.md` dengan heading tetap `## Matriks Kepemilikan Halaman` dan `## Matriks Kepemilikan Endpoint`. Kolom tabel endpoint: `| Method | FE path | BE path | Owner | Konsumen |`. Kolom tabel halaman: `| Route | Entry | View | Owner | Konsumen |`. Task 3–9 membaca owner/konsumen dari sini.
- Produces: empat template dengan heading yang dipakai skill:
  - Guardian-Brief: `## Unit`, `## Journey Terdampak`, `## Halaman & Endpoint Disentuh (owner/konsumen)`, `## Invariant Wajib Dijaga`, `## Known Pitfalls`, `## Skenario Wajib Diuji QA`.
  - Guardian-Review: `## Verdict (advisory: AMAN | BERISIKO | BROKEN)`, `## Temuan + Bukti`, `## Rekomendasi`, `## Pembaruan Vault yang Diperlukan`.
  - RCA: `## Ringkasan`, `## Dampak`, `## Timeline`, `## Rantai Telusur (View → Hook → BFF → Route → Service/Worker → DB)`, `## Akar Masalah + Bukti`, `## Perbaikan`, `## Pencegahan & Tes Regresi`.
  - Interview-JobDesk: blok `## Ringkasan Job Desk`, lalu `## Interview` berisi pertanyaan Q1–Q12 (lihat Task 3 Step 1).

- [ ] **Step 1: Tulis `.obsidian/app.json` dan `core-plugins.json`**

`app.json`: `{"newFileLocation":"current","alwaysUpdateLinks":true,"useMarkdownLinks":false,"showFrontmatter":true}`. `core-plugins.json`: `["file-explorer","global-search","graph","backlink","outgoing-link","tag-pane","properties","templates","outline"]`. Atur folder templates di `templates.json` → `{"folder":"_templates"}`.

- [ ] **Step 2: Tulis `00-MOC.md`**

Isi: frontmatter (`feature: index`, `doc_type: moc`), callout cara pakai Vault, daftar wikilink ke 5 folder fitur dan `[[Guardian-Sandwich]]`, tautan relatif ke `../adr/`, `../rca/`, `../domain/`, lalu dua matriks kepemilikan. Owner per **(method, path)** mengikuti bagian "Aturan kepemilikan" di spec. Untuk mapping `ALL`, pecah menjadi method yang benar-benar didaftarkan Fastify (cek `apps/api/src/routes/*.ts`). Isi kolom Konsumen hanya jika ada bukti grep pemanggilan path itu dari hook/view milik fitur lain.

- [ ] **Step 3: Tulis `90-sdlc/Guardian-Sandwich.md`**

Isi: diagram Mermaid dari spec, tabel tahap (Mode Tanya-jawab/RCA; Pre-Flight; PO; SA; Gerbang manusia 1; BE; FE; QA; Post-Flight advisory; Gerbang manusia 2; Sinkron Vault) dengan kolom `Tahap | Skill | Input | Output (path artefak) | Berhenti jika`. Aturan D7: verdict guardian tidak memblokir otomatis, tetapi orchestrator wajib menampilkannya di gerbang manusia 2.

- [ ] **Step 4: Verifikasi cakupan MOC**

Run: `bash $VC . 2>/dev/null | grep '^MOC' ; echo "exit=${PIPESTATUS[0]}"`
Expected: tidak ada baris `MOC missing ...` (baris `No Modules doc lists` masih boleh muncul sampai Task 7).
Run: `grep -nF '`/api/invoices`' docs/knowledge/00-MOC.md`
Expected: minimal dua baris, yaitu `POST` dengan owner `order` dan `GET` dengan owner `billing`.

- [ ] **Step 5: Commit**

```bash
git add docs/knowledge
git commit -m "docs(guardians): scaffold Obsidian vault, ownership MOC, templates, sandwich process"
```

---

### Task 3: Vault + skill `guardian-home`

**Files:**
- Create: `docs/knowledge/01-home/{Interview-JobDesk,Journey-Flow,Modules-And-Endpoints,Capabilities-And-Boundaries,RCA-And-Pitfalls}.md`
- Create: `.agents/skills/guardian-home/SKILL.md`

**Interfaces:**
- Consumes: baris owner `home` di `00-MOC.md`; template `_templates/*`.
- Produces: pola tetap yang diikuti Task 4–7.
  - `Modules-And-Endpoints.md` heading: `## Halaman`, `## Hook & Controller`, `## Endpoint (owner)`, `## Endpoint yang Dikonsumsi (owner lain)`, `## BE-only`, `## Modul Backend/Worker/Package`, `## Data (Prisma model)`.
  - `Capabilities-And-Boundaries.md` heading: `## Bisa Dilakukan`, `## Tidak Boleh Dilakukan`, `## Invariant & ADR`, `## Kode Error`.
  - `RCA-And-Pitfalls.md` heading: `## Known Pitfalls`, `## Riwayat RCA`, `## Playbook Telusur`.
  - `Journey-Flow.md`: minimal satu `sequenceDiagram` atau `flowchart` Mermaid per journey, dan tabel langkah `| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |`.
  - Skill frontmatter `name: guardian-home`, dan `description` wajib memuat frasa persis `Only invoked by sdlc-orchestrator`.

- [ ] **Step 1: Tulis `Interview-JobDesk.md`**

`## Ringkasan Job Desk` (≤10 bullet) lalu `## Interview` dengan 12 pertanyaan tetap, masing-masing dijawab beserta bukti:
Q1 Tanggung jawab utama (1 kalimat) · Q2 Halaman yang dipegang · Q3 Hook/controller · Q4 Endpoint milik sendiri · Q5 Endpoint guardian lain yang dikonsumsi · Q6 Model Prisma yang disentuh · Q7 Invariant/ADR yang dijaga · Q8 Yang tidak boleh dilakukan · Q9 Kode error yang mungkin keluar · Q10 Event realtime/queue/webhook · Q11 Insiden/RCA yang pernah terjadi · Q12 Titik telusur pertama saat ada laporan "fitur rusak".
Cakupan Home: landing/CTA modal (ADR 0013), `/pricing`, privacy/terms, metadata SEO di `apps/web/app/layout.tsx` & `metadata` per page, larangan nama model upstream di katalog publik (AGENTS.md), `apps/telemetry` (`src/index.ts` routes, `log-sync.ts`, `redis-metrics.ts`), activity log `apps/api/src/activity/service.ts`, `/admin/audit`.

- [ ] **Step 2: Tulis `Journey-Flow.md`**, minimal 3 journey: (a) pengunjung `/` → CTA → modal masuk (serah terima ke guardian-auth); (b) pengunjung `/pricing` → pilih paket → serah terima ke guardian-order; (c) event aktivitas/log → telemetry → tampilan admin audit/activities.

- [ ] **Step 3: Tulis `Modules-And-Endpoints.md`, `Capabilities-And-Boundaries.md`, `RCA-And-Pitfalls.md`** dengan heading pada blok Interfaces. `## Riwayat RCA` menautkan file `docs/rca/*` yang relevan dengan link relatif `../../rca/<file>.md`.

- [ ] **Step 4: Tulis `.agents/skills/guardian-home/SKILL.md`** (≤120 baris). Isi:
  1. Peran dan batas: read-only terhadap kode produk, hanya boleh menulis artefak Guardian Brief/Review dan usulan pembaruan Vault.
  2. Paragraf "Jika dipanggil langsung oleh user, jangan lanjut; arahkan ke `/sdlc-orchestrator`."
  3. Daftar baca wajib: 5 dokumen `01-home/` dan `00-MOC.md`.
  4. Tiga prosedur: **Pre-Flight** (isi template Guardian-Brief ke path artefak), **Post-Flight** (baca diff `git diff <base>...HEAD`, isi Guardian-Review, verdict advisory), **Tanya-jawab/RCA** (jawab dengan bukti `file:baris`, untuk RCA ikuti template RCA).
  5. Kriteria verdict: BROKEN jika langkah journey di `Journey-Flow.md` tidak lagi bisa ditelusuri ke kode; BERISIKO jika invariant di `Capabilities-And-Boundaries.md` tersentuh tanpa tes; selain itu AMAN.

- [ ] **Step 5: Verifikasi**

Run: `bash $VE . docs/knowledge/01-home`
Expected: `checked N refs` dengan N ≥ 30, exit 0.
Run: `for f in Interview-JobDesk Journey-Flow Modules-And-Endpoints Capabilities-And-Boundaries RCA-And-Pitfalls; do head -8 docs/knowledge/01-home/$f.md | grep -q 'guardian: guardian-home' || echo "bad frontmatter $f"; done; grep -c '```mermaid' docs/knowledge/01-home/Journey-Flow.md; grep -q 'Only invoked by sdlc-orchestrator' .agents/skills/guardian-home/SKILL.md && echo DESC_OK`
Expected: tidak ada `bad frontmatter`, jumlah mermaid ≥ 3, `DESC_OK`.

- [ ] **Step 6: Commit**

```bash
git add docs/knowledge/01-home .agents/skills/guardian-home
git commit -m "docs(guardians): home guardian vault and skill"
```

---

### Task 4: Vault + skill `guardian-auth`

**Files:** sama pola dengan Task 3 di `docs/knowledge/02-auth/` dan `.agents/skills/guardian-auth/SKILL.md`.

**Interfaces:** sama dengan Task 3 (heading, frontmatter, frasa description). Consumes baris owner `auth` di MOC.

- [ ] **Step 1: Tulis `Interview-JobDesk.md`** (Q1–Q12). Cakupan wajib dengan bukti: register + whitelist domain email, kebijakan password (`packages/core/src/auth/password.ts`), verifikasi email, login + OTP perangkat baru (`OtpModal`), single session `A019`/409, rate limit OTP 3x/30 menit dan 3x salah input, reset password (`A018`, `A021`, `A022`, `A008`), password change, profil anti-IDOR (`session.userId`), Google OAuth `POST /auth/google` + `docs/GOOGLE_LOGIN_ASSESSMENT.md`, NextAuth adapter (`lib/auth-actions.ts`, `lib/server-api.ts`, `app/api/session/[...nextauth]/route.ts`), `middleware.ts`, admin login Basic Auth tanpa OTP, `/admin/users`, `/admin/users/[id]`, section tester-account di `/admin/settings`. Nilai rate limit dan kode error **dikutip dari** `packages/core/src/config/rate-limit.config.ts` dan `responses.config.ts` dengan bukti baris.

- [ ] **Step 2: Tulis `Journey-Flow.md`**, minimal 6 journey: register→verifikasi email; login perangkat dikenal; login perangkat baru→OTP; login saat sesi aktif→A019; lupa→reset→konfirmasi password; Google OAuth; ditambah admin login.

- [ ] **Step 3: Tulis tiga dokumen lain.** `## Riwayat RCA` wajib memuat `RCA-2026-10-09-LOGIN-REDIRECT-BOUNCE.md`.

- [ ] **Step 4: Tulis `.agents/skills/guardian-auth/SKILL.md`** dengan struktur Step 4 Task 3, ditambah daftar "selalu panggil sebagai konsumen" (Order karena login loop di checkout, Generate karena `/api/me`→`nextGenerateAt`) jika buktinya ada di MOC.

- [ ] **Step 5: Verifikasi.** Sama dengan Task 3 Step 5 untuk folder `02-auth` dan skill `guardian-auth`. Expected: N ≥ 50, mermaid ≥ 6. Tambahan:
Run: `grep -c 'A019\|A018\|A021\|A022\|A008' docs/knowledge/02-auth/Capabilities-And-Boundaries.md`
Expected: ≥ 5.

- [ ] **Step 6: Commit** — `docs(guardians): auth guardian vault and skill`

---

### Task 5: Vault + skill `guardian-order`

**Files:** `docs/knowledge/03-order/*` (5 dokumen), `.agents/skills/guardian-order/SKILL.md`.

**Interfaces:** sama dengan Task 3. Consumes baris owner `order` di MOC.

- [ ] **Step 1: Tulis `Interview-JobDesk.md`** (Q1–Q12). Cakupan: katalog paket, metode bayar, pembuatan invoice (`POST /invoices`), initiate pay/Snap, payment-info/status, unggah bukti manual, empat webhook (Midtrans/Xendit/DANA/DOKU) dan idempotensinya, `gateway-registry.ts`, `packages/providers-{midtrans,xendit,dana,doku}`, halaman sukses/gagal/expired, admin packages dan section payment di `/admin/settings`, harga dan poin hanya dari server.
Kelima dokumen `03-order` wajib memuat callout ini tepat setelah frontmatter:
`> [!WARNING] Diekstrak dari commit cb5f3d9. Perubahan payment/wallet yang belum di-commit di main saat 2026-10-23 tidak tercakup; jalankan sinkron Vault setelah perubahan itu di-merge.`

- [ ] **Step 2: Tulis `Journey-Flow.md`**, minimal 5 journey: pilih paket→checkout→gateway→webhook→sukses; transfer manual→unggah bukti→kurasi admin (serah terima ke billing); pembayaran gagal/expired; checkout tanpa login (RCA login loop); admin ubah paket→sinkron katalog.

- [ ] **Step 3: Tulis tiga dokumen lain.** `## Riwayat RCA` wajib memuat `RCA-2026-10-09-PACKAGE-CATALOG-CACHE-SYNC.md`, `RCA-2026-10-09-UNAUTHENTICATED-CHECKOUT-LOGIN-LOOP.md`, dan `RCA-2026-10-09-DANA-REFUND-AND-CANCEL-INQUIRY.md`.

- [ ] **Step 4: Tulis skill `guardian-order`** (struktur Task 3 Step 4). Konsumen wajib: billing (invoice dan kredit poin).

- [ ] **Step 5: Verifikasi.** Sama dengan Task 3 Step 5 (N ≥ 50, mermaid ≥ 5). Tambahan:
Run: `grep -L 'cb5f3d9' docs/knowledge/03-order/*.md`
Expected: kosong (callout ada di semua file).

- [ ] **Step 6: Commit** — `docs(guardians): order guardian vault and skill`

---

### Task 6: Vault + skill `guardian-billing`

**Files:** `docs/knowledge/04-billing/*` (5 dokumen), `.agents/skills/guardian-billing/SKILL.md`.

**Interfaces:** sama dengan Task 3. Consumes baris owner `billing` di MOC.

- [ ] **Step 1: Tulis `Interview-JobDesk.md`** (Q1–Q12). Cakupan: saldo `available`/`held`, ledger `hold → capture | release` (`packages/wallet/src/ledger.ts`, ADR 0008), agregasi SQL dan locking, daftar dan detail invoice dengan paginasi server-side (ADR 0018), cancel invoice, auto-expire, SSE `/invoices/events` dan `/admin/invoices/events`, larangan polling, kurasi admin approve/reject/cancel/proof/file/payment-status, notifikasi admin, wallet adjust manual, halaman `/app/billing`, `/app/usage`, `/admin`. Callout WARNING `cb5f3d9` yang sama seperti Task 5 wajib ada di kelima dokumen.

- [ ] **Step 2: Tulis `Journey-Flow.md`**, minimal 5 journey: invoice dibayar→kredit poin→SSE update saldo; admin approve bukti manual; invoice expire otomatis; user cancel invoice; generate submit→hold→capture/release (bagian ledger, serah terima dengan generate).

- [ ] **Step 3: Tulis tiga dokumen lain.** `## Riwayat RCA` menautkan RCA yang menyentuh invoice/wallet (minimal `RCA-2026-10-09-DANA-REFUND-AND-CANCEL-INQUIRY.md` sebagai RCA bersama order).

- [ ] **Step 4: Tulis skill `guardian-billing`.** Konsumen wajib: order dan generate.

- [ ] **Step 5: Verifikasi.** Sama dengan Task 3 Step 5 (N ≥ 40, mermaid ≥ 5) dan `grep -L 'cb5f3d9' docs/knowledge/04-billing/*.md` kosong.

- [ ] **Step 6: Commit** — `docs(guardians): billing guardian vault and skill`

---

### Task 7: Vault + skill `guardian-generate`

**Files:** `docs/knowledge/05-generate-library/*` (5 dokumen), `.agents/skills/guardian-generate/SKILL.md`.

**Interfaces:** sama dengan Task 3. Consumes baris owner `generate` di MOC.

- [ ] **Step 1: Tulis `Interview-JobDesk.md`** (Q1–Q12). Cakupan: submit job 202 + `job_id`, 1 job aktif per user (409), cooldown setelah sukses dan diatur admin, release saat gagal, SSE job events, rute provider Siray/Fal, image-edit/inpaint, chat dan magic prompt + chat sessions, katalog model abstrak (larangan nama upstream), aspect ratio kanonik `apps/web/lib/aspect-ratio.ts`, uploads (multipart, batas ukuran, soft delete), library terpadu `/customer/library` (20/halaman, server-side), file stream privat, `apps/worker`, `packages/providers-{siray,fal}`, `packages/storage`, admin models/jobs/uploads, section cooldown di `/admin/settings`, reset cooldown, `.gemini/steering/ASYNC_JOB_TRACKING.md`.

- [ ] **Step 2: Tulis `Journey-Flow.md`**, minimal 6 journey: T2I submit→worker→SSE→library; I2I/I2V dengan upload referensi; inpaint/image-edit; job gagal→release; tab kedua→409; magic prompt/chat; upscale→terlihat di library.

- [ ] **Step 3: Tulis tiga dokumen lain.** `## Riwayat RCA` wajib memuat `RCA_20261005_UPSCALE_IMAGE_TRACKING.md` dan `rca-upscale-library-visibility.md`.

- [ ] **Step 4: Tulis skill `guardian-generate`.** Konsumen wajib: billing (hold/capture) dan home (katalog publik), jika terbukti di MOC.

- [ ] **Step 5: Verifikasi seluruh cakupan Vault**

Run: `bash $VE . docs/knowledge/05-generate-library` → N ≥ 60, exit 0.
Run: `bash $VC . ; echo "exit=$?"`
Expected: tanpa output, `exit=0` (semua FE path dan halaman sudah punya pemilik dan tercantum di Modules doc).
Run: `for f in docs/rca/*.md; do grep -rqF "$(basename "$f")" docs/knowledge/0*/RCA-And-Pitfalls.md || echo "RCA tak tertaut: $f"; done`
Expected: tanpa output. File RCA yang belum tertaut ditambahkan ke guardian yang paling relevan, misalnya `rca-database-error-disclosure.md` setelah dibaca isinya.

- [ ] **Step 6: Commit** — `docs(guardians): generate & library guardian vault and skill`

---

### Task 8: Skill spesialis SDLC (po, sa, be, fe, qa, doc) + pointer Grok

**Files:**
- Create: `.agents/skills/sdlc-{po,sa,be,fe,qa,doc}/SKILL.md`
- Modify (ganti isi menjadi pointer): `.grok/agents/{po,sa,be,fe,qa,doc}.md`
- Unchanged: `.grok/roles/*.toml`, `.grok/workflows/aidlc-mvp.rhai` (Grok tidak dipakai; keputusan builder).

**Interfaces:**
- Consumes: template Guardian-Brief (dibaca PO/SA/BE/FE/QA sebagai input wajib), MOC.
- Produces: setiap skill punya heading tetap `## Peran`, `## Milik (boleh tulis)`, `## Dilarang`, `## Input Wajib`, `## SOP` (sub-modul bernomor), `## Output (path artefak)`, `## Selesai Berarti`. `description` memuat `Only invoked by sdlc-orchestrator`.

- [ ] **Step 1: Pindahkan isi SOP lama tanpa kehilangan aturan.** Untuk tiap role, semua bullet di `.grok/agents/<role>.md` saat ini wajib muncul (boleh disusun ulang) di `SKILL.md` baru. Tambahan per role:
  - **po**: sub-modul (1) baca Guardian Brief semua guardian terdampak, (2) user story + Given/When/Then, (3) out of scope, (4) daftar skenario QA yang menyalin `## Skenario Wajib Diuji QA` dari brief.
  - **sa**: sub-modul (1) kontrak API + error code, (2) pembaruan `apps/web/lib/api-mapping.ts` sebagai kontrak (rancangan, bukan implementasi), (3) dampak Prisma, (4) ADR baru jika ada keputusan terkunci yang berubah, (5) unit DAG BE/FE, (6) bila owner atau konsumen berubah, catat perubahan baris MOC yang diperlukan.
  - **be**: dipecah menjadi sub-modul **BE-API & Domain** (`apps/api`, `packages/core`, `packages/wallet`, `packages/db`, `prisma/`) dan **BE-Worker & Adapter** (`apps/worker`, `apps/telemetry`, `packages/providers-*`, `packages/storage`), masing-masing dengan checklist invariannya.
  - **fe**: dipecah menjadi **FE-Controller** (hooks, SSE, query keys, api-mapping) dan **FE-View** (views/components Mantine, tanpa inline style), plus aturan dari `.agents/rules/frontend-expert.md` (dirujuk, tidak disalin). Koreksi instruksi lama "hook melakukan polling `GET /api/jobs/:id`" menjadi SSE sesuai AGENTS.md (larangan polling).
  - **qa**: 7 mandatory case lama + skenario dari Guardian Brief, fail-closed, output `docs/qa/<unit-id>.md`.
  - **doc**: **Vault Curator** dengan sub-modul (1) terima `## Pembaruan Vault yang Diperlukan` dari setiap Guardian Review, (2) perbarui dokumen fitur + `updated` + `source_commit`, (3) jalankan `$VE` dan `$VC` (dengan path script yang diberikan orchestrator), (4) tautkan RCA baru ke `RCA-And-Pitfalls.md`, (5) jaga MOC.

- [ ] **Step 2: Ganti `.grok/agents/<role>.md` menjadi pointer** (frontmatter `name/description` asli dipertahankan), dengan isi:
`SOP role ini dipindah ke .agents/skills/sdlc-<role>/SKILL.md (Antigravity). Baca file itu. Jangan menambah aturan di sini.`

- [ ] **Step 3: Verifikasi tidak ada aturan yang hilang**

Run: `git show HEAD:.grok/agents/qa.md | grep -E '^[0-9]+\.' | sed 's/^[0-9]*\. //' | while read -r l; do grep -qiF "${l:0:30}" .agents/skills/sdlc-qa/SKILL.md || echo "hilang: $l"; done`
Expected: tanpa output. Ulangi pola ini untuk bullet `- ` di be/fe/po/sa/doc dengan `grep -E '^- '`. Baris yang sengaja dikoreksi (polling di fe) dicatat di pesan commit.
Run: `grep -L 'Only invoked by sdlc-orchestrator' .agents/skills/sdlc-*/SKILL.md`
Expected: hanya `sdlc-orchestrator` yang belum ada, karena dibuat di Task 9.

- [ ] **Step 4: Commit** — `docs(guardians): move SDLC specialist SOPs to Antigravity skills (fe: polling→SSE fix)`

---

### Task 9: Skill `sdlc-orchestrator` (Guardian Sandwich)

**Files:**
- Create: `.agents/skills/sdlc-orchestrator/SKILL.md`
- Create: `.agents/skills/sdlc-orchestrator/references/dispatch-prompts.md`
- Modify (pointer): `.grok/agents/orchestrator.md`

**Interfaces:**
- Consumes: semua skill dari Task 3–8, MOC, `90-sdlc/Guardian-Sandwich.md`, nama artefak di Global Constraints.
- Produces: `description` yang memicu skill untuk **setiap** permintaan pengembangan, bug, tanya-jawab fitur, atau RCA di repo ini (D13). Frasa wajib: `Single entry point for all feature questions, RCA, and development in ai-gen-free`.

- [ ] **Step 1: Tulis `SKILL.md`** (≤200 baris) dengan bagian:
  1. **Aturan keras** dari orchestrator lama (tidak menulis kode produk, tidak mengubah ADR terkunci, dispatch contract).
  2. **Klasifikasi permintaan** ke salah satu mode: `TANYA` (pertanyaan fitur), `RCA` (laporan rusak), `UBAH` (fitur/bugfix/refactor).
  3. **Penentuan guardian**: cocokkan halaman/endpoint/path yang disebut user dengan MOC → owner + konsumen. Jika tidak cocok, tanya user satu pertanyaan.
  4. **Mode TANYA/RCA**: invoke subagent guardian pemilik (read-only). Untuk RCA, guardian menulis `docs/rca/RCA-YYYY-MM-DD-<SLUG>.md`, lalu `sdlc-doc` menautkannya. Tampilkan jawaban dengan bukti.
  5. **Mode UBAH (Guardian Sandwich)**, berurutan: Pre-Flight (semua guardian terdampak, paralel) → `sdlc-po` → `sdlc-sa` → **gerbang manusia 1** (tampilkan brief + PO + SA) → `sdlc-be` → `sdlc-fe` → `sdlc-qa` → Post-Flight (guardian terdampak, paralel, advisory) → **gerbang manusia 2** (tampilkan verdict QA + semua verdict guardian; user memutuskan) → `sdlc-doc` sinkron Vault.
  6. **Cara memanggil subagent**: `invoke_subagent` dengan `TypeName: self`, prompt dari `references/dispatch-prompts.md` yang menyuruh subagent membaca `.agents/skills/<skill>/SKILL.md` dan bertindak sebagai skill itu. Sertakan unit id, path boleh/dilarang, artefak yang harus ditulis, dan base commit untuk diff Post-Flight.
  7. **Berhenti jika**: subagent menulis di luar ownership, QA `passed=false` (tetap tampilkan ke user), atau guardian melaporkan MOC tidak memuat path yang disentuh (minta `sdlc-sa` memperbarui MOC dulu).

- [ ] **Step 2: Tulis `references/dispatch-prompts.md`**: satu template prompt per skill (5 guardian × 3 mode + 6 spesialis), masing-masing dengan placeholder `{unit_id}`, `{base_commit}`, `{allowed_paths}`, `{forbidden_paths}`, `{artifact_path}`, `{feature}`.

- [ ] **Step 3: Ganti `.grok/agents/orchestrator.md` menjadi pointer** dengan pola yang sama seperti Task 8 Step 2.

- [ ] **Step 4: Verifikasi**

Run: `grep -L 'Only invoked by sdlc-orchestrator' .agents/skills/guardian-*/SKILL.md .agents/skills/sdlc-{po,sa,be,fe,qa,doc}/SKILL.md; grep -c 'Single entry point for all feature questions, RCA, and development in ai-gen-free' .agents/skills/sdlc-orchestrator/SKILL.md`
Expected: grep `-L` kosong, count = 1.
Run: `for s in guardian-home guardian-auth guardian-order guardian-billing guardian-generate sdlc-po sdlc-sa sdlc-be sdlc-fe sdlc-qa sdlc-doc; do grep -q "$s" .agents/skills/sdlc-orchestrator/references/dispatch-prompts.md || echo "no prompt: $s"; done`
Expected: tanpa output.

- [ ] **Step 5: Commit** — `docs(guardians): sdlc-orchestrator skill with Guardian Sandwich flow`

---

### Task 10: Pointer steering + verifikasi cakupan BE-only

**Files:**
- Modify: `AGENTS.md` (bagian `## SDLC (AIDLC slice)` dan daftar `## Baca dulu, urut`)
- Modify: `GEMINI.md`, `aidlc/README.md`, `docs/README.md`, `.kiro/steering/README.md`

**Interfaces:**
- Consumes: nama skill dan path Vault.

- [ ] **Step 1: Perbarui pointer**
  - `AGENTS.md`: di `## Baca dulu, urut`, tambahkan item `docs/knowledge/00-MOC.md — peta pemilik fitur & Vault guardian`. Ganti isi `## SDLC (AIDLC slice)` menjadi: Conductor `.agents/skills/sdlc-orchestrator` (Antigravity, pintu masuk tunggal), daftar 5 guardian, daftar 6 spesialis, alur Guardian Sandwich (tautan ke `docs/knowledge/90-sdlc/Guardian-Sandwich.md`), aturan "Orchestrator tidak menulis kode produk" dan "QA fail-closed" tetap, ditambah "verdict guardian advisory; keputusan di gerbang manusia".
  - `aidlc/README.md`: tabel pemetaan agen ditambah kolom `Skill Antigravity`, lalu baris guardian; bagian "Cara menjalankan" ditambah `### Antigravity (kanonik)` → `/sdlc-orchestrator`.
  - `docs/README.md`: baris `| [knowledge/00-MOC.md](./knowledge/00-MOC.md) | Vault Obsidian guardian per fitur (buka folder docs/knowledge di Obsidian) |`.
  - `.kiro/steering/README.md`: baris tabel `| Antigravity | .agents/skills/ (sdlc-*, guardian-*) + AGENTS.md |`.
  - `GEMINI.md`: satu baris pointer ke `/sdlc-orchestrator` dan `docs/knowledge/00-MOC.md`.

- [ ] **Step 2: Verifikasi route BE-only tercantum**

```bash
{ grep -rhoE 'app\.(get|post|patch|put|delete)\("[^"]+"' apps/api/src/routes/*.ts | grep -oE '"[^"]+"';
  grep -rhoE '^\s+"/[^"]+",' apps/api/src/routes/auth.ts apps/api/src/routes/jobs.ts apps/api/src/routes/payment.ts | grep -oE '"[^"]+"';
  grep -hoE 'app\.(get|post)\("[^"]+"' apps/telemetry/src/index.ts | grep -oE '"[^"]+"'; } \
| tr -d '"' | sort -u | while read -r p; do
  cat docs/knowledge/0*-*/Modules-And-Endpoints.md | grep -qF "\`$p\`" || echo "BE route tak tercantum: $p"; done
```
Expected: tanpa output. Route yang muncul ditambahkan ke `## BE-only` milik guardian yang tepat, lalu Step 2 diulang.

- [ ] **Step 3: Verifikasi ulang semuanya**

Run: `bash $VC . && for d in docs/knowledge/0*-*; do bash $VE . "$d" || echo "FAIL $d"; done`
Expected: tidak ada `FAIL`, dan setiap folder menampilkan `checked N refs`.

- [ ] **Step 4: Commit** — `docs(guardians): point steering files to Antigravity skills and vault`

---

### Task 11: Uji jalan (dry run) di sesi Antigravity baru

**Files:** tidak ada file yang di-commit. Artefak dry run dihapus di akhir.

- [ ] **Step 1: Mode TANYA.** Buka sesi Antigravity baru dengan CWD `/home/ubuntu/projects/ai-gen-free-guardians` dan kirim: `/sdlc-orchestrator Apa yang terjadi pada poin user jika job generate gagal?`
Expected: orchestrator memilih mode TANYA, memanggil `guardian-generate` (dan `guardian-billing` sebagai konsumen), lalu menjawab "hold dilepas, cooldown tidak dipasang" dengan minimal 2 bukti `file:baris` yang valid. Tidak ada file kode yang berubah (`git status --short` kosong).

- [ ] **Step 2: Mode UBAH sampai gerbang 1.** Kirim: `/sdlc-orchestrator unit DRYRUN-order-note: tambahkan catatan opsional pada invoice saat checkout`.
Expected: Pre-Flight menulis `docs/product/DRYRUN-order-note.guardian-brief.order.md` dan `...billing.md`, lalu PO dan SA menulis artefaknya, lalu orchestrator **berhenti** di gerbang manusia 1. Jawab "batalkan".

- [ ] **Step 3: Bersihkan.** `git status --short` → hapus semua file `DRYRUN-*` dan pastikan kosong.

- [ ] **Step 4: Serahkan ke pemilik.** Laporkan: path branch/worktree, daftar commit (`git log --oneline main..docs/feature-guardians`), hasil Step 1–2, dan instruksi membuka Vault (`Obsidian → Open folder as vault → docs/knowledge`). Merge ke `main` diputuskan pemilik melalui superpowers:finishing-a-development-branch.
