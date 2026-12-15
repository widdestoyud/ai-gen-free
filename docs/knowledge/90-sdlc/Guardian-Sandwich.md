---
feature: sdlc
doc_type: process
---

# Alur Proses SDLC Guardian Sandwich

Alur **Guardian Sandwich** adalah mekanisme orkestrasi rekayasa perangkat lunak yang menggabungkan 7 peran spesialis SDLC dengan 5 agen penjaga fitur (**Feature Guardians**). Guardian bertindak sebagai pengawal domain pengetahuan yang memastikan setiap perubahan kode tidak merusak journey pengguna, melanggar invariant arsitektur, atau mengulang kesalahan masa lalu (*pitfalls*).

## Diagram Alur

```mermaid
flowchart TD
  U[Permintaan user via /sdlc-orchestrator] --> M{Mode}
  M -->|Tanya-jawab / RCA| G1[Guardian pemilik, read-only] --> R[Jawaban / RCA + update RCA-And-Pitfalls via doc]
  M -->|Perubahan| P[Lookup owner+konsumen di 00-MOC]
  P --> PF[PRE-FLIGHT: Guardian Brief tiap guardian terdampak]
  PF --> PO --> SA --> H1[Gerbang manusia] --> BE --> FE --> QA
  QA --> POST[POST-FLIGHT: Guardian Review advisory]
  POST --> H2[Gerbang manusia: terima/tolak]
  H2 --> D[doc: sinkron Vault + verifikasi bukti file:baris]
```

## Prinsip & Aturan Utama

1. **Titik Masuk Tunggal (D13)**: Semua interaksi pengguna, baik permohonan fitur baru, perbaikan bug, penelusuran insiden (RCA), maupun tanya-jawab teknis, **wajib** melalui `/sdlc-orchestrator`. Guardian dan spesialis SDLC tidak pernah dipanggil langsung oleh pengguna.
2. **Koordinasi Pemilik & Konsumen (D8)**: Berdasarkan [[00-MOC|Matriks Kepemilikan]], setiap endpoint atau halaman memiliki satu *owner* utama dan nol atau lebih *konsumen*. Jika suatu endpoint atau halaman disentuh oleh rencana perubahan, orchestrator wajib memicu sesi Pre-Flight untuk guardian *owner* dan seluruh guardian *konsumen* terkait.
3. **Sifat Advisory Post-Flight (D7)**: Temuan dari guardian pada tahap Post-Flight bersifat **advisory** (`AMAN`, `BERISIKO`, atau `BROKEN`). Verdict `BERISIKO` atau `BROKEN` tidak menghentikan/memblokir pipeline secara otomatis, tetapi orchestrator **wajib menampilkannya secara transparan pada Gerbang Manusia 2** sehingga pengambil keputusan manusia memiliki konteks risiko lengkap sebelum menyetujui atau menolak perubahan.
4. **Verifikasi Bukti `file:baris` (D5 & D10)**: Dokumen pengetahuan dalam Vault maupun analisis Guardian tidak boleh memuat klaim tanpa rujukan berkas dan baris yang valid di basis kode. Agen `sdlc-doc` memverifikasi validitas ini pada tahap sinkronisasi akhir.

---

## Tabel Tahapan Siklus SDLC

| Tahap | Skill | Input | Output (path artefak) | Berhenti jika |
|---|---|---|---|---|
| **Mode Tanya-jawab / RCA** | `sdlc-orchestrator` → `guardian-*` | Pertanyaan pengguna, log error, atau deskripsi insiden | Jawaban tanya-jawab langsung atau draf RCA `docs/rca/RCA-YYYY-MM-DD-<SLUG>.md` | Insiden tidak terbukti atau informasi awal tidak cukup untuk direproduksi |
| **Pre-Flight (Analisis Dampak)** | `guardian-*` (Owner & Konsumen) | Deskripsi permohonan unit kerja & pemetaan route di [[00-MOC]] | `docs/product/<unit-id>.guardian-brief.<feature>.md` | Terdapat invariant sistem yang dilanggar secara fatal atau permohonan melanggar boundary |
| **PO (Product Owner)** | `sdlc-po` | Permintaan pengguna + seluruh Guardian Brief | `docs/product/<unit-id>.prd.md` | Permintaan kontradiktif dengan invariant produk atau tidak feasible |
| **SA (System Architect)** | `sdlc-sa` | PRD + Guardian Brief | `docs/architecture/<unit-id>.arch.md` | Desain arsitektur melanggar ADR dasar atau batasan modul kanonik |
| **Gerbang Manusia 1** | `sdlc-orchestrator` (interaksi user) | Guardian Brief, PRD, dan Dokumen Arsitektur | Persetujuan eksplisit user (`Lanjut` / `Revisi` / `Batal`) | User menolak rencana teknis atau meminta revisi scope |
| **BE (Backend Engineer)** | `sdlc-be` | Dokumen Arsitektur + Guardian Brief | Kode backend Fastify (`apps/api/`), service, migrasi prisma, test unit BE | Gagal build backend atau tes unit baru/lama gagal (*red*) |
| **FE (Frontend Engineer)** | `sdlc-fe` | Dokumen Arsitektur + Guardian Brief + Kontrak BE | Komponen/view Next.js (`apps/web/`), custom hooks, test FE | Gagal build frontend (`next build` / TypeScript error) |
| **QA (Quality Assurance)** | `sdlc-qa` | PRD, Arch, daftar skenario wajib uji dari Guardian Brief | `docs/qa/<unit-id>.qa-report.md` + automated tests | Terdapat skenario uji kritis yang gagal atau regresi pada journey eksisting |
| **Post-Flight (Advisory Review)** | `guardian-*` (Owner & Konsumen) | Git diff perubahan, implementasi BE/FE, dan laporan QA | `docs/qa/<unit-id>.guardian-review.<feature>.md` | *Tidak memblokir otomatis (advisory D7)*. Temuan `BERISIKO`/`BROKEN` dilaporkan ke Gerbang Manusia 2 |
| **Gerbang Manusia 2** | `sdlc-orchestrator` (interaksi user) | Ringkasan QA report + Verdict Advisory dari seluruh Guardian Review | Keputusan user (`Terima & Rilis` / `Tolak & Perbaiki`) | User memutuskan perbaikan wajib dilakukan sebelum rilis |
| **Sinkron Vault** | `sdlc-doc` | Seluruh artefak unit kerja + diff kode final | Pembaruan dokumen di `docs/knowledge/` (`Modules-And-Endpoints.md`, `Journey-Flow.md`, dll.) | Ditemukan tautan bukti `file:baris` yang tidak valid pada basis kode |

---

## Konvensi Penamaan Artefak Runtime

Selama eksekusi alur SDLC di atas, artefak berikut dihasilkan secara dinamis:
- **Guardian Brief**: `docs/product/<unit-id>.guardian-brief.<feature>.md` (dihasilkan oleh tiap guardian terdampak di tahap Pre-Flight).
- **Guardian Review**: `docs/qa/<unit-id>.guardian-review.<feature>.md` (dihasilkan oleh tiap guardian terdampak di tahap Post-Flight).
- **RCA Baru**: `docs/rca/RCA-YYYY-MM-DD-<SLUG>.md` (dihasilkan saat penanganan insiden/bug kritis).
- **PRD**: `docs/product/<unit-id>.prd.md`
- **Arsitektur**: `docs/architecture/<unit-id>.arch.md`
- **Laporan QA**: `docs/qa/<unit-id>.qa-report.md`
