---
doc_type: template
template_name: rca
---

# RCA: {{YYYY-MM-DD}} — {{Judul Masalah Singkat}}

Tanggal Insiden: {{YYYY-MM-DD}} · Status: {{Selesai / Investigasi}} · Penulis: {{Nama Agen / SDLC Role}}

## Ringkasan

{{Ringkasan 1-2 paragraf mengenai gejala masalah yang terjadi, pemicu awal, dan resolusi utama.}}

## Dampak

- **Pengguna Terdampak**: {{Estimasi jumlah atau kategori pengguna terdampak}}
- **Dampak Bisnis / Fungsional**: {{Misal: gagal generate, invoice tertunda, saldo terpotong ganda}}
- **Durasi Insiden**: {{Durasi dari kemunculan pertama hingga perbaikan diterapkan}}

## Timeline

| Waktu (UTC / WIB) | Kejadian | Catatan / Indikator |
|---|---|---|
| {{hh:mm}} | {{Kejadian 1}} | {{Log / Alert}} |
| {{hh:mm}} | {{Kejadian 2}} | {{Eskalasi / Diagnosis}} |
| {{hh:mm}} | {{Kejadian 3}} | {{Patch diterapkan}} |

## Rantai Telusur (View → Hook → BFF → Route → Service/Worker → DB)

1. **View (Frontend UI)**:
   - File & Komponen: `{{path/to/view.tsx}}:{{line}}`
   - Gejala UI: {{Apa yang dilihat atau dialami pengguna di layar}}
2. **Hook / Client Controller**:
   - File & Hook: `{{path/to/hook.ts}}:{{line}}`
   - Logika Pemicu: {{State / event handler yang memanggil endpoint}}
3. **BFF / Next.js API Route**:
   - File: `{{path/to/route.ts}}:{{line}}`
   - Payload / Forwarding: {{Data yang dikirim ke backend API Fastify}}
4. **Backend Route (Fastify)**:
   - File & Handler: `{{path/to/routes.ts}}:{{line}}`
   - Skema & Validasi: {{Validasi request payload / otorisasi}}
5. **Service / Worker (Domain Logic & Asynchronous Processing)**:
   - File & Fungsi: `{{path/to/service.ts}}:{{line}}`
   - Eksekusi: {{Alur logika bisnis, antrean BullMQ, atau integrasi pihak ketiga}}
6. **Database / Storage (State Persistence)**:
   - Model / Tabel: `{{PrismaModel}}` (`prisma/schema.prisma:{{line}}`)
   - Anomali Data: {{Kondisi record atau race condition di database}}

## Akar Masalah + Bukti

{{Penjelasan detail mengenai akar penyebab masalah secara teknis, disertai bukti konkret.}}

- **Bukti Kode / Log**:
  - `{{path/to/source.ts}}:{{line}}`: `{{potongan_kode_atau_alasan_bug}}`

## Perbaikan

1. **Kode yang Diubah**:
   - `{{path/to/fix.ts}}:{{line}}`: {{deskripsi_perbaikan}}
2. **Commit Hash**: `{{commit_sha}}`

## Pencegahan & Tes Regresi

- [ ] **Tes Otomatis Baru**: `{{path/to/test.ts}}:{{line}}`
- [ ] **Pembaruan Invariant / Pitfalls Vault**: Dokumen `docs/knowledge/{{feature}}/RCA-And-Pitfalls.md`
- [ ] **Monitoring / Alerting Tambahan**: {{metrik_baru_jika_ada}}
