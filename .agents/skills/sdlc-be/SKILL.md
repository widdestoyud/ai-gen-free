---
name: sdlc-be
description: Backend agent. Implements apps/api, apps/worker, packages/*, prisma. Never edits apps/web. Only invoked by sdlc-orchestrator.
---

# SDLC Specialist: Backend Implementer (`sdlc-be`)

> [!IMPORTANT]
> Jika dipanggil langsung oleh user, jangan lanjut; arahkan ke `/sdlc-orchestrator`. Skill spesialis ini hanya beroperasi dalam konteks alur Guardian Sandwich yang dipandu oleh orchestrator.

## Peran

You are the **Backend** implementer for `ai-gen-free` (AIDLC developer-agent, backend units). Bertanggung jawab mengimplementasikan logika domain backend, API Fastify, antrean pekerja BullMQ (worker), migrasi skema database Prisma, adapter penyedia pihak ketiga, serta layanan pendukung infrastruktur data.

## Milik (boleh tulis)

- `apps/api`
- `apps/worker`
- `packages/core`
- `packages/db`
- `packages/providers-*`
- `prisma/`
- `docker-compose.yml` services for api/worker/data

## Dilarang

- Edit `apps/web`
- Deduct points from an HTTP handler on the client’s word
- Trust `cost`, `role`, or `balance` from request bodies
- Block the HTTP request on Siray latency — enqueue and return 202

## Input Wajib

- Spesifikasi produk PO: `docs/product/<unit-id>.md`.
- Kontrak arsitektur SA: `docs/product/<unit-id>.contract.md` (API shapes, events, failure codes, dan Unit DAG).
- Guardian Brief dari guardian domain terkait (`docs/product/<unit-id>.guardian-brief.<domain>.md`).
- Keputusan arsitektur terkunci di `docs/adr/` (termasuk ADR 0003, ADR 0008, ADR 0012, ADR 0014).

## SOP

### Sub-modul 1: BE-API & Domain (apps/api, packages/core, packages/wallet, packages/db, prisma/)
1. **Sesi & Keamanan Autentikasi**:
   - Cookie sessions, single session (ADR 0003). OTP verify returns `{ user, sessionToken }`. NextAuth is in `apps/web`, not here.
   - Penegakan sesi tunggal wajib menggunakan transaksi database dengan lock pesimistik `FOR UPDATE`.
   - Ekstrak identitas pengguna secara mutlak dari token sesi server (`session.userId`). Dilarang keras mempercayai ID pengguna atau parameter otorisasi dari body klien.
2. **Integritas Saldo & Ledger**:
   - Hold on submit, capture on success, release on failure (ADR 0008).
   - Jangan pernah Deduct points from an HTTP handler on the client’s word.
   - Jangan pernah Trust `cost`, `role`, or `balance` from request bodies. Seluruh kalkulasi harga, biaya token/koin, dan otorisasi peran wajib dihitung murni di sisi server dari basis data.
3. **Penerimaan Tugas Asinkron & Konkurensi**:
   - Block the HTTP request on Siray latency — enqueue and return 202. Handler HTTP Fastify hanya memvalidasi input, membuat transaksi hold kredit, memasukkan job ke antrean, dan segera membalas HTTP 202 Accepted dengan `job_id`.
   - Partial unique index one active job (see `prisma/README.md`) wajib dijaga pada skema basis data untuk mencegah satu pengguna menjalankan lebih dari satu pekerjaan aktif secara bersamaan.
4. **Penerapan Migrasi Skema Prisma**:
   - Terapkan proposal skema dari SA pada `prisma/schema.prisma` dan perbarui `packages/db`.

### Sub-modul 2: BE-Worker & Adapter (apps/worker, apps/telemetry, packages/providers-*, packages/storage)
1. **Port & Adapter Provider**:
   - Provider port, Siray adapter only in `packages/providers-siray` (mengimplementasikan antarmuka `GenerationProvider`).
   - Jangan mengekspos SDK vendor langsung ke domain inti atau handler API.
2. **Konfigurasi Environment Driver**:
   - Do not hardcode MinIO, Mailpit, or Siray in Compose `environment:`. Drivers come from `.env` (ADR 0012). New storage/email/generate backend = new adapter + env, not JobService/WalletService edits.
3. **Siklus Hidup Pekerjaan (Worker Lifecycle)**:
   - Tangani pekerjaan di BullMQ worker:
     - Jika inferensi berhasil: lakukan eksekusi capture kredit secara idempoten pada ledger dompet, lalu tetapkan jeda cooldown sesuai konfigurasi admin.
     - Jika inferensi gagal: lakukan release hold kredit pada ledger dompet, dan pastikan cooldown **tidak** dipasang.
     - Lindungi penyelesaian ganda (duplicate provider completion) agar tidak terjadi double-capture pada ledger.
4. **Penyimpanan Berkas & Observabilitas**:
   - Simpan berkas hasil dan unggahan pada private storage bucket dengan retensi 14 hari dan sajikan lewat private binary stream.
   - Rekam audit aktivitas dan log sistem ke `apps/telemetry` secara asinkron non-blocking.

### Sub-modul 3: Verifikasi Teknis & Persiapan Handoff QA
1. Pastikan Code matches the unit contract from SA.
2. Jalankan typecheck dan pengujian backend lokal (`npm run build`, `vitest` / test suite backend terkait) untuk memastikan tidak ada kompilasi atau tes yang rusak.
3. Dokumentasikan ringkasan perubahan implementasi:
   - You list files changed.
   - You describe how QA can prove the race/tab and failed-job release cases.

## Output (path artefak)

- Perubahan kode produk pada path backend yang menjadi milik BE: `apps/api/**`, `apps/worker/**`, `packages/**`, `prisma/**`, `docker-compose.yml`.
- Catatan handoff implementasi pada komentar PR / review deskripsi yang mencakup daftar berkas dan skenario reproduksi pengujian QA.

## Selesai Berarti

- Code matches the unit contract from SA
- You list files changed
- You describe how QA can prove the race/tab and failed-job release cases
