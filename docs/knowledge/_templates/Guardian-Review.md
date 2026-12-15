---
doc_type: template
template_name: guardian-review
---

# Guardian Review: {{unit_id}} — Fitur {{feature_name}}

Tanggal: {{date}} · Guardian: {{guardian_name}} · Status: Post-Flight Advisory Review

## Verdict (advisory: AMAN | BERISIKO | BROKEN)

**Verdict**: {{AMAN | BERISIKO | BROKEN}}

> [!NOTE] Sifat Advisory (D7)
> Hasil review ini bersifat penasihat teknis (*advisory*). Keputusan akhir penerimaan dan penggabungan kode berada pada persetujuan manusia di Gerbang Manusia 2.

- **Ringkasan Evaluasi**: {{penjelasan_singkat_alasan_verdict}}

## Temuan + Bukti

| # | Kategori (Invariant / Journey / Pitfall / Kontrak) | Tingkat Keparahan (Kritis / Sedang / Rendah) | Deskripsi Temuan | Bukti Kode (`file:baris`) |
|---|---|---|---|---|
| 1 | {{kategori}} | {{keparahan}} | {{deskripsi_temuan}} | `{{path/to/file}}:{{line}}` |
| 2 | {{kategori}} | {{keparahan}} | {{deskripsi_temuan}} | `{{path/to/file}}:{{line}}` |

## Rekomendasi

1. **Tindakan Perbaikan Segera**:
   - {{rekomendasi_tindakan_sebelum_merge}}
2. **Mitigasi / Catatan Rilis**:
   - {{catatan_mitigasi_operasional}}

## Pembaruan Vault yang Diperlukan

- [ ] `docs/knowledge/{{feature_folder}}/Modules-And-Endpoints.md`: {{tambah_atau_update_endpoint_baru}}
- [ ] `docs/knowledge/{{feature_folder}}/Journey-Flow.md`: {{perbarui_diagram_mermaid_atau_tabel_langkah}}
- [ ] `docs/knowledge/{{feature_folder}}/Capabilities-And-Boundaries.md`: {{perbarui_batasan_atau_kode_error}}
- [ ] `docs/knowledge/{{feature_folder}}/RCA-And-Pitfalls.md`: {{catat_pitfall_baru_jika_ada}}
