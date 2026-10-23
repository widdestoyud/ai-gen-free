---
doc_type: template
template_name: interview-jobdesk
---

# Job Desk & Wawancara Domain: {{feature_name}}

Tanggal: {{date}} · Penanggung Jawab: {{guardian_name}}

## Ringkasan Job Desk

- Tanggung Jawab Utama: {{deskripsi_singkat_tanggung_jawab}}
- Cakupan Layar Pengguna: {{daftar_halaman_utama}}
- Cakupan API & Endpoint: {{daftar_endpoint_kunci}}
- Integrasi Layanan Backend / Worker: {{daftar_service_atau_package}}
- Sumber Data Utama: {{tabel_prisma_utama}}
- Invariant Kunci: {{ringkasan_invariant}}
- Batasan Keras: {{larangan_utama}}

---

## Interview

### Q1: Tanggung jawab utama (1 kalimat)
> Apa mandat tunggal dari fitur ini di dalam sistem?

{{Jawaban 1 kalimat dengan lingkup jelas.}}
*Bukti:* `{{path/to/file}}:{{line}}`

### Q2: Halaman yang dipegang
> Rute halaman apa saja yang secara penuh dimiliki oleh fitur ini?

- `{{route_1}}` — `{{entry_file}}:{{line}}`
- `{{route_2}}` — `{{entry_file}}:{{line}}`

### Q3: Hook/controller
> Custom hooks atau controller apa saja di sisi klien yang mengelola logika antarmuka fitur ini?

- `{{hook_1}}` — `{{path/to/hook.ts}}:{{line}}`
- `{{hook_2}}` — `{{path/to/hook.ts}}:{{line}}`

### Q4: Endpoint milik sendiri
> Endpoint API apa saja yang status kepemilikannya penuh dipegang oleh fitur ini?

| Method | FE Path | BE Path | Handler Backend | Bukti File:Baris |
|---|---|---|---|---|
| `{{method}}` | `{{fe_path}}` | `{{be_path}}` | `{{handler_function}}` | `{{file}}:{{line}}` |

### Q5: Endpoint guardian lain yang dikonsumsi
> Endpoint milik guardian fitur lain apa saja yang dipanggil atau dibutuhkan oleh halaman/hook fitur ini?

| Method | FE Path | Owner Asli | Dipanggil Dari (File:Baris) | Tujuan Penggunaan |
|---|---|---|---|---|
| `{{method}}` | `{{fe_path}}` | {{owner_feature}} | `{{consumer_file}}:{{line}}` | {{alasan_konsumsi}} |

### Q6: Model Prisma yang disentuh
> Tabel atau entitas Prisma database apa saja yang dibaca atau dimodifikasi oleh fitur ini?

- `{{PrismaModel1}}` — `prisma/schema.prisma:{{line}}` (Akses: Read / Write)
- `{{PrismaModel2}}` — `prisma/schema.prisma:{{line}}` (Akses: Read / Write)

### Q7: Invariant/ADR yang dijaga
> Aturan arsitektur fundamental atau keputusan ADR apa saja yang wajib selalu ditegakkan tanpa kompromi?

1. **{{Invariant 1 / ADR-XXXX}}**: {{Penjelasan aturan}} — Bukti implementasi: `{{path}}:{{line}}`
2. **{{Invariant 2 / ADR-XXXX}}**: {{Penjelasan aturan}} — Bukti implementasi: `{{path}}:{{line}}`

### Q8: Yang tidak boleh dilakukan
> Batasan keras (*boundaries*) atau anti-pola apa saja yang dilarang dilakukan di dalam domain fitur ini?

- [ ] {{Larangan 1, misal: tidak boleh mengubah saldo tanpa ledger}} — Bukti batasan: `{{path}}:{{line}}`
- [ ] {{Larangan 2, misal: tidak boleh menampilkan nama upstream model}} — Bukti batasan: `{{path}}:{{line}}`

### Q9: Kode error yang mungkin keluar
> Kode error spesifik (@ai-gen-free/core atau HTTP error) apa saja yang diproduksi oleh domain fitur ini?

| Kode Error | HTTP Status | Kondisi Pemicu | Bukti File:Baris |
|---|---|---|---|
| `{{ERROR_CODE_1}}` | {{400}} | {{kondisi}} | `{{path}}:{{line}}` |
| `{{ERROR_CODE_2}}` | {{403}} | {{kondisi}} | `{{path}}:{{line}}` |

### Q10: Event realtime/queue/webhook
> Event asinkron apa saja yang dipancarkan atau ditangani (SSE, Redis/BullMQ queue, atau webhook gateway)?

- **SSE**: `{{sse_endpoint}}` — `{{file}}:{{line}}`
- **BullMQ**: `{{queue_name}}` — `{{file}}:{{line}}`
- **Webhook**: `{{webhook_route}}` — `{{file}}:{{line}}`

### Q11: Insiden/RCA yang pernah terjadi
> Insiden atau kegagalan apa yang pernah terdokumentasi dan apa pelajaran yang dipetik?

- [[../../rca/{{RCA-FILE}}|{{Judul RCA}}]] — Pelajaran: {{ringkasan_solusi}}

### Q12: Titik telusur pertama saat ada laporan "fitur rusak"
> Jika ada tiket keluhan atau laporan error dari user, berkas kode atau log mana yang harus diperiksa pertama kali?

1. **Titik Entri Klien**: `{{path/to/view_or_hook.ts}}:{{line}}`
2. **Titik Entri Backend**: `{{path/to/route.ts}}:{{line}}`
3. **Titik Proses / Worker**: `{{path/to/service.ts}}:{{line}}`
