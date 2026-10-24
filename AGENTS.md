# AGENTS.md — cara manusia dan AI melanjutkan proyek ini

Baca file ini **sebelum** menulis kode. Berlaku untuk Grok, Claude, Kiro, Cursor, Codex, Copilot, Gemini, atau agen lain.

Proyek ini adalah platform generator web (t2i / i2i / t2v / i2v, belakangan inpaint/face swap). Bahasa UI: Indonesia. Yurisdiksi operasional: Indonesia.

Steering per-tool **menunjuk ke file ini**. Jangan mengarang aturan baru yang bertentangan. Salinan di `.kiro/steering/`, `.grok/rules/`, `.cursor/rules/`, `CLAUDE.md`, `.github/copilot-instructions.md` hanya pointer + detail scoped.

## Baca dulu, urut

1. `AGENTS.md` (file ini)
2. `docs/README.md` — peta dokumen
3. `docs/knowledge/00-MOC.md` — peta pemilik fitur & Vault guardian
4. `docs/architecture.md` — sistem
5. `docs/adr/` — keputusan yang **sudah dikunci**
6. `prisma/schema.prisma` — sumber kebenaran data
7. `aidlc/README.md` — SDLC, orchestrator, PO/SA/BE/FE/QA
8. `docs/strategy/business-strategy-references.md` & `docs/strategy/business-strategy-plan.md` — basis pengetahuan bisnis, marketing, sales & rencana strategi real
9. `docs/github/milestones.md` — papan M0–M5
10. `docs/catatan-risiko-hukum-platform.md` — batas produk, bukan nasihat hukum
11. Scoped: `apps/web/AGENTS.md`, `apps/api/AGENTS.md` jika menyentuh folder itu

Jangan mengarang ulang arsitektur. Jika ingin mengubah keputusan di `docs/adr/`, buat ADR baru yang mencabut yang lama. Jangan diam-diam menyimpang.

## Apa yang sudah dikunci

- Monorepo TypeScript. **Bukan** semua logika di Next.js.
- `apps/web` = UI Next.js. `apps/api` = HTTP. `apps/worker` = job panjang. `packages/core` = domain.
- Prisma + PostgreSQL.
- Antrian Redis + BullMQ.
- File lewat port `ObjectStorage` (`STORAGE_DRIVER`: r2 / s3 / minio). TTL 14 hari. Compose **tidak** mengunci MinIO.
- Email OTP lewat port `EmailPort` (`SMTP_*`). Mailpit opsional (`--profile mailpit`), bukan wajib.
- Poin: ledger + hold/capture/release. Klien tidak pernah memotong poin.
- Satu sesi login per user. Login baru mencabut sesi lama.
- Satu job aktif per user. Tab baru tidak boleh generate paralel.
- Sukses generate → cooldown (default 12 jam), **diatur admin**.
- Gagal generate → poin dilepas, cooldown tidak jalan, user boleh generate lagi.
- Provider generate: port + adapter. Adapter pertama: **Siray**. Adapter lain = paket baru + register, tanpa mengubah job/wallet/UI.
- Ganti storage / email / sesi browser / generate: **hanya adapter + env** (ADR 0012). Presentation (flow, komponen, layout) dan use case tidak berubah.
- Auth & User Security (ADR 0014):
  - Signup via `POST /customer/register`: input `email` + `password`. Whitelist domain email resmi: `@gmail.com`, `@yahoo.com`, `@ymail.com` (menolak email test/palsu). Password minimal 8 karakter, setidaknya 1 huruf kapital dan 1 angka.
  - Verifikasi email wajib via `POST /auth/email-validation` sebelum user diizinkan masuk.
  - Login via `POST /customer/login` (pelanggan) dan `POST /admin/login` (admin): input `email`/`username` + `password`. Login pertama kali atau ganti perangkat pada pelanggan memicu OTP verifikasi ke email. Jika user/admin **sudah dalam posisi login** (membawa cookie/token sesi aktif atau login ulang di perangkat yang sama), request login **dilarang mengembalikan HTTP 200** dan wajib melempar error reusable `ALREADY_LOGGED_IN` (`A019`, HTTP 409).
  - Request/resend OTP via `POST /auth/otp`: dibatasi maksimal 3x per 30 menit (lockout 30 menit jika terlampaui).
  - Validasi OTP via `POST /auth/otp-validation`: maksimal 3x salah input OTP sebelum kode dikunci permanen.
  - Profil pelanggan via `GET/PATCH /customer/profile`: input nama alias, telepon, KTP, alamat. **Bebas celah IDOR**: identitas user diambil mutlak dari cookie sesi server (`session.userId`), tidak boleh mempercayai ID dari body/query. Fastify tidak memakai prefix `/api` kecuali `GET /api/health`.
  - Reset kata sandi (ADR 0015): `POST /auth/password-reset` `{ email }` (email belum terdaftar → `A018`); tautan dicek `POST /auth/password-reset-validation`; password baru `POST /auth/password-reset-confirm` `{ token, password }`. Request ulang diblokir 1 jam atau sampai konfirmasi (`A021`); setelah sukses ganti password diblokir 24 jam (`A022`); rate limit 3x per IP (`A008`). Token hash, bukan plaintext. Durasi/kuota hanya di `rate-limit.config.ts`.
  - Konfigurasi terpusat: Rate limit di `packages/core/src/config/rate-limit.config.ts` dan respon di `packages/core/src/config/responses.config.ts`. Terikat error reusable `ALREADY_LOGGED_IN` (`A019`, 409) untuk seluruh pencegahan aktivitas saat sesi masih aktif.
- Cookie/sesi **browser**: adapter v1 NextAuth (ADR 0010) di belakang `lib/auth-actions.ts` + `lib/server-api.ts`. Halaman/komponen **tidak** mengimpor `next-auth`. Identity/OTP/satu-sesi tetap di `apps/api`.
- UI: **Mantine**. Dilarang style inline `style={{ … }}`. Item berulang = komponen di `apps/web/components/` (ADR 0011).
- SoC Web (ADR 0013): Controller = custom hooks di `apps/web/hooks/`, presentation = komponen di `components/` & `app/`. Landing `/` memakai CTA untuk modal masuk (tidak auto-buka); OTP modal hanya jika perangkat baru. Setelah login → `/app/generate`. Admin `/admin` = Basic Auth (bukan publik) + username/password, tanpa OTP. Kode error ber-prefix (`AXXX`, `BXXX`, dll.) dan `transaction_id` di seluruh endpoint.
- Payload HTTP (ADR 0016): **dilarang** mengirim payload aksi sebagai query string. Email, token, OTP, password, profil, dan field aksi lain **wajib** JSON body pada `POST`/`PATCH`/`PUT`. Bukan `?token=`, `?email=`, `?code=`. Pengecualian: filter/pagination GET daftar (`limit`, `offset`, `q`, `status`) — itu bukan payload. Tautan di email boleh membawa token di URL halaman FE; request ke API tetap body.
- Arsitektur Web & Pemetaan API (ADR 0017):
  - **Struktur Web**: `apps/web/app/` hanya berisi routing/entry point (`page.tsx`, `layout.tsx`, `route.ts`). Logika presentation halaman diisolasi ke `apps/web/views/<halaman>/`. Komponen yang spesifik pada halaman tersebut ditaruh di `apps/web/views/<halaman>/components/`. Folder `apps/web/components/` **hanya dan mutlak** memuat komponen UI generic reusable primitives (`app-link`, `page-shell`, `error-alert`, `empty-state`, `item-card`, `otp-modal`, dll.).
  - **Pemisahan Generate & Library**: `/app/generate` berfokus khusus pada studio/prompt submit; seluruh riwayat media yang telah digenerate dipusatkan di `/app/library` (hit `GET /api/library` yang dipetakan ke `GET /customer/generated-lists`).
  - **Kamus API Mapping**: Seluruh endpoint FE (`/api/*`) wajib terdaftar di `apps/web/lib/api-mapping.ts` (`API_MAPPINGS` & `resolveBackendPath`) untuk menjamin transparansi pemetaan kontrak FE ke Fastify backend (`/customer/...`, `/admin/...`, `/invoices/...`).
- Koleksi & Environment Postman: hanya **1 file koleksi** (`postman/ai-gen-free.postman_collection.json`) dan **1 file environment** (`postman/local.postman_environment.json`). Update Postman wajib menjaga tepat 1 koleksi dan 1 environment tanpa file ganda/duplikat.
- Paginasi, Pengurutan, & Penyaringan Server-Side (ADR 0018): Seluruh API daftar data (`GET /admin/invoices`, `GET /admin/users`, `GET /customer/invoices`, `GET /customer/generated-lists`, `GET /admin/audit-logs`, dll.) **WAJIB** mengeksekusi paginasi (`page`, `limit`), penyaringan (`status`, `q`), dan pengurutan (`sortBy`, `sortOrder`) secara server-side pada database query layer dengan dukungan PostgreSQL Composite Indexing. Frontend (`apps/web`) **DILARANG** mengambil seluruh data lalu melakukan slice/filter/sort di memori browser.
- **Larangan Polling / Refetch Interval di Frontend**: `apps/web` **DILARANG** melakukan refetch atau polling data ke API secara berkala menggunakan interval (`refetchInterval` pada TanStack Query ataupun polling berulang via `setInterval`). Seluruh sinkronisasi data realtime lintas modul (seperti saldo wallet, status transaksi/invoice, dsb.) **WAJIB** murni *event-driven* melalui Server-Sent Events (SSE `/api/invoices/events`) dan invalidasi query cache on-demand (`queryClient.invalidateQueries(...)`).
- Seluruh stack jalan lewat Docker Compose.


## SDLC (AIDLC slice)

Conductor: `.agents/skills/sdlc-orchestrator` (Antigravity, pintu masuk tunggal)  

Guardians:
- `guardian-home` (Halaman landing, beranda publik, catalog preview, model showcases, dan observabilitas dasar)
- `guardian-auth` (Registrasi, verifikasi email, login, OTP tantangan, sesi tunggal, profil, reset sandi, auth admin)
- `guardian-order` (Katalog paket koin, checkout tagihan, integrasi gateway, webhook pembayaran, upload bukti transfer)
- `guardian-billing` (Ledger saldo koin, hold/capture/release job AI, kedaluwarsa invoice, rekonsiliasi, kurasi transfer manual)
- `guardian-generate` (Studio inferensi AI, antrian worker, cooldown pasca-sukses, library media, retensi berkas)

Spesialis:
- `sdlc-po` (Product Owner — intent, stories, acceptance)
- `sdlc-sa` (System Architect — domain, kontrak, ADR, units)
- `sdlc-be` (Backend Developer — implementasi API, worker, database, packages)
- `sdlc-fe` (Frontend Developer — implementasi Next.js, views, components, hooks Mantine)
- `sdlc-qa` (Quality Assurance — verifikasi tes, NFR, fail-closed)
- `sdlc-doc` (Documentation — sinkronisasi dokumentasi, ADR, dan Vault Obsidian)

Alur: [Guardian Sandwich](docs/knowledge/90-sdlc/Guardian-Sandwich.md) (Pre-Flight Guardian → PO → SA → Gerbang Manusia 1 → BE → FE → QA → Post-Flight Guardian → Gerbang Manusia 2 → Doc).

Orchestrator **tidak** menulis kode produk. Construction hanya setelah gerbang manusia pada artefak PO+SA. QA fail-closed. Verdict guardian advisory; keputusan di gerbang manusia.

## Diagram Archify

HTML di `docs/archify/html/`. JSON di `docs/archify/src/`. Skill: `archify-docs`.

## SOLID di repo ini

| Huruf | Artinya di kode |
|---|---|
| S | Satu service satu alasan berubah: `JobService`, `WalletService`, `AuthService`, `CooldownService` terpisah |
| O | Provider/storage/email/sesi baru = class baru + register + env, bukan `if (driver === ...)` di wallet/job/halaman |
| L | Setiap adapter memenuhi `GenerationProvider` / `ObjectStorage` / `EmailPort` / kontrak sesi web tanpa syarat tersembunyi |
| I | Jangan paksa adapter video mengimplementasi t2i. Capability dinyatakan di provider |
| D | `apps/api` dan `apps/worker` bergantung pada port di `packages/core/ports`. Halaman web bergantung pada `lib/auth-actions` + HTTP API, bukan NextAuth/Siray/R2 |

UI dan Route Handler Next.js **dilarang** memanggil SDK Siray, Prisma wallet mutation, atau BullMQ langsung. Mereka hanya HTTP ke `apps/api`.

## Yang tidak boleh dilakukan agen

- Menyimpan JWT access token di `localStorage`.
- Cookie sesi browser custom di luar adapter sesi (`lib/auth-actions`), atau PrismaAdapter NextAuth.
- Meng-hardcode MinIO/Mailpit/Siray di Compose `environment:` atau di halaman UI.
- Mengubah layout/komponen/flow hanya karena ganti R2, SMTP, atau merek Auth.js (ADR 0012).
- `style={{ … }}` di `apps/web` (pakai Mantine / komponen).
- Percaya `cost` / `balance` / `role` dari body klien.
- `UPDATE users SET points = points - n`.
- `POST` generate yang menunggu sampai gambar jadi (harus 202 + job_id).
- Membuat admin lewat register publik.
- Menyimpan OTP atau session token dalam bentuk plaintext.
- Mengirim email, token, OTP, password, atau payload aksi lain lewat query param.
- Public-read bucket untuk hasil generate.
- Face swap orang nyata sebagai fitur default tanpa keputusan produk baru + ADR.
- Memanggil atau mendaftarkan endpoint API di frontend tanpa mencatatnya di `apps/web/lib/api-mapping.ts`.
- Melakukan client-side slicing/pagination, filtering, atau sorting pada daftar data di frontend (ADR 0018).
- Mengekspos nama model upstream (OpenAI, Bytedance, Alibaba, Flux, GPT, Seedance, Wan, Qwen, dsb.) dan nama provider (Siray, dsb.) pada endpoint publik/pelanggan yang diakses browser (seperti `GET /api/catalog/generate`, `GET /customer/models`, `GET /customer/generated-lists`, dsb.). Endpoint browser hanya boleh mengekspos identifier abstrak (`t2i-standard`, `t2i-spicy`, `video-standard`, `video-spicy`), mode, isSpicy, dan matriks poin (`costPoints`/`videoConfigPoints`). Detail provider dan nama model mentah hanya untuk internal backend worker dan panel admin `/admin/*`.
- **Integrasi API/Model & Mapping Aspect Ratio**: Setiap integrasi provider/model baru di `packages/providers-*` **WAJIB** merujuk pada kamus mapping aspect ratio kanonik sistem (`apps/web/lib/aspect-ratio.ts`). Karena tiap model upstream memiliki format payload berbeda (misal: enum string `portrait_16_9`/`landscape_16_9`, object `{ width, height }`, atau dimensi pixel), adapter provider wajib mengonversi rasio kanonik (`9:16`, `16:9`, `1:1`, `2:3`, `3:2`, dll.) ke format payload spesifik model tersebut. **DILARANG** mengabaikan aspect ratio pilihan user atau membiarkan output fallback ke default model (seperti 1024x1024 / 1:1) saat user memilih orientasi non-square.

## Cara menambah fitur

1. Domain dulu di `packages/core` (use case + tes).
2. Port jika butuh I/O baru.
3. Adapter (Prisma / Siray / SMTP / queue).
4. Endpoint di `apps/api`.
5. UI di `apps/web`.
6. Update dokumen jika kontrak berubah.

## Tes minimum yang wajib ada sebelum klaim “selesai”

- Race dua tab submit job: hanya satu yang `queued`/`running`.
- Login di perangkat kedua: sesi pertama mati.
- Job gagal: hold dilepas, cooldown tidak terpasang.
- Job sukses: capture sekali (idempoten), cooldown terpasang.
- Webhook/poll duplikat tidak double-capture.
- User A tidak bisa `GET` job user B.

## Konvensi

- TypeScript strict.
- ID: `cuid()`.
- Waktu: UTC di server, tampil lokal di UI.
- Error API: `{ error: { code, message } }`.
- Log: jangan kirim foto input / prompt kesusilaan ke Sentry tanpa redaksi.
- Commit: kecil, satu topik. Jangan campur schema + UI acak.
- **Standar Pengujian Provider (Probing / Diagnostik Upstream)**:
  - Setiap kali agen atau developer mengirim request uji coba langsung (ad-hoc / probing / diagnostik) ke API upstream provider (Fal.ai, Siray, dll.), prompt **WAJIB** menyertakan prefix terstandarisasi:
    - Format: `[TEST:DEV] <prompt>` atau `[TEST:QA] <prompt>` (contoh: `"[TEST:DEV] cat standing on grass"`).
  - Tujuannya agar seluruh riwayat pemanggilan di dashboard atau log provider dapat diidentifikasi secara konsisten dan transparan sebagai pengujian sistem/developer, bukan lalu lintas pengguna nyata.
  - Setiap eksekusi probing wajib mencatat minimal: `Timestamp`, `Provider & Model Endpoint`, `Request ID`, dan `Output Dimensions/Status`.

## Directives & Permissions Agent

- Agen diizinkan secara otomatis mengeksekusi perintah terminal alur pengujian & pengembangan (`cmd /c git status`, `cmd /c git diff`, `cmd /c pnpm test`, `cmd /c git add`, `cmd /c git commit`, `cmd /c git push`, `docker compose`).
- Agen diizinkan mengedit dan membuat file kode di dalam workspace tanpa perlu konfirmasi manual berulang.
