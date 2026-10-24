---
doc_type: template
template_name: guardian-brief
---

# Guardian Brief: {{unit_id}} — Fitur {{feature_name}}

Tanggal: {{date}} · Guardian: {{guardian_name}} · Status: Pre-Flight Brief

## Unit
- **Unit ID**: {{unit_id}}
- **Judul Permohonan**: {{title}}
- **Tipe Perubahan**: {{fitur_baru | perbaikan_bug | refaktor | perubahan_skema}}
- **Deskripsi Ringkas**: {{ringkasan_permohonan}}

## Journey Terdampak
- **Journey Utama**: {{nama_journey_terdampak}}
- **Langkah Spesifik**: {{tahap_dalam_journey_yang_berubah}}
- **Dampak Pengalaman Pengguna**: {{dampak_terhadap_alur_interaksi}}

## Halaman & Endpoint Disentuh (owner/konsumen)
| Tipe | Path / Route | Peran Fitur Ini (Owner / Konsumen) | Detail Modifikasi / Panggilan |
|---|---|---|---|
| Halaman | `{{route}}` | {{owner | konsumen}} | {{detail_perubahan}} |
| Endpoint | `{{method}} {{fe_path}}` | {{owner | konsumen}} | {{detail_payload_atau_respons}} |

## Invariant Wajib Dijaga
- [ ] {{invariant_1_beserta_alasan_dan_referensi_adr}}
- [ ] {{invariant_2_beserta_alasan_dan_referensi_adr}}
- [ ] {{invariant_3_beserta_alasan_dan_referensi_adr}}

## Known Pitfalls
- **Potensi Kesalahan 1**: {{deskripsi_pitfall}}
  - *Cara Menghindari*: {{panduan_pencegahan}}
- **Potensi Kesalahan 2**: {{deskripsi_pitfall}}
  - *Cara Menghindari*: {{panduan_pencegahan}}

## Skenario Wajib Diuji QA
1. **Skenario Positif (Happy Path)**:
   - *Langkah*: {{langkah_pengujian}}
   - *Ekspektasi*: {{hasil_yang_diharapkan}}
2. **Skenario Negatif (Edge Case / Error Handling)**:
   - *Langkah*: {{langkah_pengujian}}
   - *Ekspektasi*: {{penolakan_aman_atau_kode_error_tertentu}}
3. **Skenario Regresi Journey Terkait**:
   - *Langkah*: {{langkah_pengujian_cross_feature}}
   - *Ekspektasi*: {{journey_konsumen_tetap_berfungsi_normal}}
