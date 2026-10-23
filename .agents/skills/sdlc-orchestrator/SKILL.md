---
name: sdlc-orchestrator
description: Single entry point for all feature questions, RCA, and development in ai-gen-free. Routes queries, bugs, and changes through Feature Guardians and SDLC specialists using the Guardian Sandwich flow.
---

# SDLC Orchestrator (`sdlc-orchestrator`)

Pintu gerbang tunggal untuk penanganan tanya-jawab fitur, analisis akar masalah (RCA), dan seluruh alur pengembangan di repositori `ai-gen-free`. Orchestrator bertindak sebagai konduktor utama yang mengoordinasikan interaksi antara pengguna, 5 Feature Guardians (`guardian-home`, `guardian-auth`, `guardian-order`, `guardian-billing`, `guardian-generate`), dan 6 spesialis SDLC (`sdlc-po`, `sdlc-sa`, `sdlc-be`, `sdlc-fe`, `sdlc-qa`, `sdlc-doc`).

## 1. Aturan Keras (Hard Rules)

1. **Dilarang Menulis Kode Produk**: Jangan memodifikasi file aplikasi (`apps/**`, `packages/**`), skema Prisma, atau antarmuka UI secara langsung. Seluruh pekerjaan kode wajib didelegasikan ke subagent spesialis.
2. **Dilarang Mengubah ADR Terkunci**: Jangan pernah mengubah dokumen ADR terkunci di `docs/adr/`. Perubahan desain atau keputusan baru memerlukan pembuatan berkas ADR baru oleh `sdlc-sa`.
3. **Dispatch Contract**: Orchestrator tidak mengeksekusi sendiri analisis domain atau pengodean. Setiap pemanggilan subagent wajib menyertakan unit ID, daftar path yang diizinkan dan dilarang, target path artefak, serta base commit.
4. **Validasi Batasan**: Tolak hasil kerja bila subagent memodifikasi berkas di luar `allowed_paths` yang telah ditetapkan.
5. **Fail-Closed QA**: Hasil QA dengan status `passed=false` wajib menghentikan rilis otomatis dan dilaporkan secara transparan kepada pengguna.

## 2. Klasifikasi Permintaan

Setiap permintaan pengguna diklasifikasikan ke dalam salah satu dari 3 mode:
- **`TANYA`**: Pertanyaan seputar pemahaman fitur, alur pengguna (*journey*), batasan modul, atau logika bisnis tanpa perubahan kode.
- **`RCA`**: Laporan kegagalan sistem, insiden bug, error runtime, atau investigasi akar masalah (*Root Cause Analysis*).
- **`UBAH`**: Permintaan penambahan fitur baru, perbaikan bug (*bugfix*), modifikasi logika/skema, atau refaktor kode.

## 3. Penentuan Guardian Terdampak

1. Baca `docs/knowledge/00-MOC.md` (Matriks Kepemilikan Sistem).
2. Cocokkan halaman, rute Fastify/Next.js, atau modul kode yang disebut dalam permintaan:
   - **Owner Guardian**: Domain penjaga utama pemilik halaman atau endpoint tersebut.
   - **Consumer Guardians**: Semua domain penjaga lain yang hook/view/service-nya mengonsumsi endpoint atau modul terkait.
3. **Jika Tidak Cocok / Ambigu**: Jika path tidak ditemukan di `00-MOC.md`, ajukan tepat **satu pertanyaan klarifikasi** kepada pengguna untuk memastikan domain/modul yang dimaksud sebelum melanjutkan.

## 4. Alur Mode TANYA dan RCA

### Mode TANYA
1. Panggil subagent guardian pemilik secara read-only menggunakan template prompt mode Tanya.
2. Guardian mengekstrak jawaban dari Vault `docs/knowledge/<domain>/` dan kode aktual dengan bukti `file:baris`.
3. Tampilkan jawaban terstruktur kepada pengguna beserta kutipan bukti berkas dan baris rujukan.

### Mode RCA (Root Cause Analysis)
1. Panggil subagent guardian pemilik secara read-only menggunakan template prompt mode RCA.
2. Guardian menginvestigasi insiden di basis kode dan menulis laporan di `docs/rca/RCA-YYYY-MM-DD-<slug>.md`.
3. Panggil subagent `sdlc-doc` untuk menautkan berkas RCA tersebut ke `docs/knowledge/<domain>/RCA-And-Pitfalls.md`.
4. Tampilkan ringkasan RCA (akar masalah, mitigasi, dan bukti `file:baris`) kepada pengguna.

## 5. Mode UBAH (Alur Guardian Sandwich)

Dijalankan secara berurutan sesuai alur `docs/knowledge/90-sdlc/Guardian-Sandwich.md`:

1. **Pre-Flight (Analisis Dampak Guardian)**:
   - Panggil subagent seluruh guardian terdampak (owner + seluruh konsumen) secara paralel.
   - Setiap guardian menulis `docs/product/<unit_id>.guardian-brief.<feature>.md`.
2. **PO (`sdlc-po`)**:
   - Menerima permintaan user dan seluruh Guardian Brief.
   - Menghasilkan PRD dan kriteria penerimaan di `docs/product/<unit_id>.prd.md`.
3. **SA (`sdlc-sa`)**:
   - Menerima PRD dan seluruh Guardian Brief.
   - Menghasilkan desain arsitektur di `docs/architecture/<unit_id>.arch.md` (dan ADR baru jika diperlukan).
4. **Gerbang Manusia 1 (Human Gate 1)**:
   - Tampilkan ringkasan Guardian Brief, PRD, dan Dokumen Arsitektur kepada pengguna.
   - Minta persetujuan eksplisit pengguna (`Lanjut` / `Revisi` / `Batal`). Jangan lanjut ke implementasi tanpa persetujuan.
5. **BE (`sdlc-be`)**:
   - Mengimplementasikan endpoint API, worker, ledger, database, atau adapter sesuai desain SA.
6. **FE (`sdlc-fe`)**:
   - Mengimplementasikan antarmuka web di `apps/web` mengonsumsi kontrak BE yang telah dibekukan.
7. **QA (`sdlc-qa`)**:
   - Menjalankan 7 skenario wajib AGENTS.md, skenario PRD/Arch, dan skenario Guardian Brief.
   - Menghasilkan laporan evaluasi di `docs/qa/<unit_id>.qa-report.md`.
8. **Post-Flight (Advisory Guardian Review)**:
   - Panggil subagent seluruh guardian terdampak secara paralel untuk me-review git diff implementasi (`base_commit` ke HEAD) dan laporan QA.
   - Setiap guardian menulis `docs/qa/<unit_id>.guardian-review.<feature>.md` dengan verdict advisory (`AMAN`, `BERISIKO`, atau `BROKEN`).
9. **Gerbang Manusia 2 (Human Gate 2)**:
   - Tampilkan ringkasan verdict QA (`passed: true/false`) dan seluruh verdict advisory guardian kepada pengguna.
   - Keputusan akhir rilis berada di tangan pengguna (`Terima & Rilis` / `Tolak & Perbaiki`).
10. **Sinkron Vault (`sdlc-doc`)**:
    - Jika pengguna menerima, panggil `sdlc-doc` untuk memperbarui Vault `docs/knowledge/`, menautkan artefak, dan memverifikasi integritas referensi `file:baris`.

## 6. Pola Pemanggilan Subagent

Gunakan tool `invoke_subagent` dengan spesifikasi:
- `TypeName: self`
- `Role`: Nama peran subagent (misal: `Guardian Auth`, `SDLC PO`, `SDLC BE`, dst.)
- `Prompt`: Ambil template yang relevan dari `.agents/skills/sdlc-orchestrator/references/dispatch-prompts.md`. Prompt menginstruksikan subagent membaca `.agents/skills/<skill>/SKILL.md` dan bertindak sebagai skill tersebut.
- Parameter wajib dalam prompt dispatch:
  - `{unit_id}`: Identitas unit kerja (misal: `TASK-20261024-ORDER-01`).
  - `{base_commit}`: Commit SHA basis awal sebelum implementasi dimulai (untuk referensi diff Post-Flight).
  - `{allowed_paths}`: Daftar path berkas yang boleh dimodifikasi.
  - `{forbidden_paths}`: Daftar path berkas yang dilarang disentuh.
  - `{artifact_path}`: Path berkas artefak yang wajib dihasilkan.
  - `{feature}`: Domain fitur (`home`, `auth`, `order`, `billing`, `generate`).

## 7. Kondisi Berhenti (Stop Conditions)

Hentikan eksekusi atau minta konfirmasi pengguna bila menemui kondisi berikut:
1. **Pelanggaran Batasan Kepemilikan**: Subagent memodifikasi berkas di luar `allowed_paths`. Batalkan perubahan dan minta perbaikan.
2. **QA Gagal (`passed=false`)**: Terjadi kegagalan uji atau regresi. Jangan rilis otomatis. Tampilkan hasil secara transparan pada Gerbang Manusia 2.
3. **Path Tidak Terpetakan di MOC**: Guardian mendeteksi bahwa endpoint/halaman yang disentuh belum terdaftar di `docs/knowledge/00-MOC.md`. Hentikan implementasi dan minta `sdlc-sa` memetakan kepemilikan di MOC terlebih dahulu.
4. **Penolakan Pengguna**: Pengguna menolak hasil kerja pada Gerbang Manusia 1 atau 2.
