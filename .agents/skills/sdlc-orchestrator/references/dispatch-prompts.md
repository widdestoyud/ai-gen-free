# Dispatch Prompts Reference for SDLC Orchestrator

Dokumen ini memuat template prompt pemanggilan subagent untuk 5 Feature Guardians (masing-masing 3 mode: Pre-Flight, Post-Flight, dan Tanya/RCA) serta 6 Spesialis SDLC.

Setiap template memuat 6 placeholder wajib:
- `{unit_id}`: Identitas unit kerja (misal: `TASK-20261024-FEAT-01`)
- `{base_commit}`: Commit SHA basis awal sebelum perubahan dimulai
- `{allowed_paths}`: Daftar path berkas yang boleh dimodifikasi atau ditulis
- `{forbidden_paths}`: Daftar path berkas yang dilarang disentuh
- `{artifact_path}`: Path absolut/relatif berkas artefak yang wajib dihasilkan
- `{feature}`: Domain fitur (`home`, `auth`, `order`, `billing`, `generate`)

---

## 1. Feature Guardians

### 1.1. guardian-home

#### Mode: Pre-Flight
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-home.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-home/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Pre-Flight:
1. Pelajari permohonan unit kerja `{unit_id}` untuk domain `{feature}` dan periksa kepemilikan di `docs/knowledge/00-MOC.md`.
2. Lakukan evaluasi dampak pada etalase publik (landing, pricing, terms, privacy), SEO, dan telemetri.
3. Susun Guardian Brief dan tuliskan ke `{artifact_path}` sesuai format standar.
4. Pastikan tidak memodifikasi file di luar `{allowed_paths}` dan hormati `{forbidden_paths}`.
5. Laporkan kembali ringkasan brief dan path artefak kepada orchestrator.
```

#### Mode: Post-Flight
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-home.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-home/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Post-Flight:
1. Evaluasi git diff implementasi dari commit basis `{base_commit}` hingga HEAD, serta tinjau laporan QA untuk unit `{unit_id}` domain `{feature}`.
2. Periksa apakah terdapat regresi pada tampilan landing, pricing, terms, audit log, atau pipeline telemetry.
3. Tentukan verdict advisory (`AMAN`, `BERISIKO`, atau `BROKEN`) dan tuliskan ulasan ke `{artifact_path}`.
4. Pastikan hanya menulis pada `{allowed_paths}` dan dilarang menyentuh `{forbidden_paths}`.
5. Laporkan verdict dan temuan penting kepada orchestrator.
```

#### Mode: Tanya / RCA
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-home.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-home/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Tanya / RCA:
1. Untuk pertanyaan fitur: telusuri Vault `docs/knowledge/01-home/` dan kode aktual, lalu jawab dengan bukti `file:baris`.
2. Untuk investigasi insiden/RCA: identifikasi akar masalah terkait etalase atau telemetri, formulasikan mitigasi, dan tulis laporan ke `{artifact_path}`.
3. Beroperasi secara read-only terhadap kode produk. Jangan sentuh `{forbidden_paths}`, dan hanya tulis di `{allowed_paths}` jika mode RCA.
4. Laporkan jawaban atau temuan RCA beserta bukti konkret kepada orchestrator.
```

---

### 1.2. guardian-auth

#### Mode: Pre-Flight
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-auth.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-auth/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Pre-Flight:
1. Pelajari permohonan unit kerja `{unit_id}` untuk domain `{feature}` dan periksa matriks kepemilikan di `docs/knowledge/00-MOC.md`.
2. Analisis dampak terhadap autentikasi, single session lock, kebijakan password, whitelist email, OTP rate limits, dan NextAuth callback.
3. Susun Guardian Brief dan simpan ke `{artifact_path}`.
4. Patuhi batasan penulisan: hanya tulis pada `{allowed_paths}` dan hindari `{forbidden_paths}`.
5. Laporkan ringkasan temuan dan skenario wajib uji ke orchestrator.
```

#### Mode: Post-Flight
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-auth.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-auth/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Post-Flight:
1. Periksa git diff dari commit basis `{base_commit}` hingga HEAD dan telaah hasil uji QA untuk unit `{unit_id}` domain `{feature}`.
2. Verifikasi kepatuhan terhadap proteksi sesi tunggal, batasan OTP, validasi token, dan rute internal `/auth/google`.
3. Tetapkan verdict advisory (`AMAN`, `BERISIKO`, atau `BROKEN`) dan tuliskan ulasan ke `{artifact_path}`.
4. Pastikan hanya menulis pada `{allowed_paths}` dan tidak memodifikasi `{forbidden_paths}`.
5. Laporkan verdict advisory dan temuan keamanan/regresi ke orchestrator.
```

#### Mode: Tanya / RCA
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-auth.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-auth/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Tanya / RCA:
1. Untuk pertanyaan fitur: gali Vault `docs/knowledge/02-auth/` dan kode autentikasi aktual, lalu berikan jawaban disertai bukti `file:baris`.
2. Untuk investigasi RCA: analisis insiden kegagalan login, OTP, atau sesi, susun laporan mitigasi di `{artifact_path}`.
3. Patuhi aturan read-only terhadap kode produk. Jangan memodifikasi `{forbidden_paths}` dan batasi output pada `{allowed_paths}`.
4. Laporkan penjelasan lengkap atau draf laporan RCA ke orchestrator.
```

---

### 1.3. guardian-order

#### Mode: Pre-Flight
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-order.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-order/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Pre-Flight:
1. Tinjau permohonan unit kerja `{unit_id}` untuk domain `{feature}` berdasarkan kepemilikan di `docs/knowledge/00-MOC.md`.
2. Analisis dampak perubahan terhadap katalog paket topup, pembuatan invoice `POST /api/invoices`, gateway registry, dan verifikasi webhook.
3. Susun Guardian Brief dan tulis ke `{artifact_path}`.
4. Patuhi batasan penulisan pada `{allowed_paths}` dan jangan sentuh `{forbidden_paths}`.
5. Laporkan ringkasan brief dan rekomendasi proteksi transaksi ke orchestrator.
```

#### Mode: Post-Flight
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-order.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-order/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Post-Flight:
1. Audit git diff dari commit basis `{base_commit}` hingga HEAD dan telaah hasil QA untuk unit `{unit_id}` domain `{feature}`.
2. Verifikasi integritas tanda tangan webhook (`timingSafeEqual`), validasi server-side harga/poin paket, dan bukti transfer manual.
3. Tentukan verdict advisory (`AMAN`, `BERISIKO`, atau `BROKEN`) dan tuliskan ulasan ke `{artifact_path}`.
4. Tulis berkas hanya pada `{allowed_paths}` dan hindari modifikasi pada `{forbidden_paths}`.
5. Laporkan verdict advisory dan evaluasi risiko finansial ke orchestrator.
```

#### Mode: Tanya / RCA
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-order.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-order/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Tanya / RCA:
1. Untuk pertanyaan seputar order: buka Vault `docs/knowledge/03-order/` dan kode sumber terkait, jawab dengan bukti valid `file:baris`.
2. Untuk investigasi RCA: analisis anomali checkout, webhook mismatch, atau kegagalan paket, lalu tulis laporan ke `{artifact_path}`.
3. Beroperasi secara read-only terhadap kode produk. Jangan memodifikasi `{forbidden_paths}`, patuhi `{allowed_paths}`.
4. Laporkan jawaban terperinci atau laporan investigasi RCA kepada orchestrator.
```

---

### 1.4. guardian-billing

#### Mode: Pre-Flight
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-billing.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-billing/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Pre-Flight:
1. Pelajari permohonan unit kerja `{unit_id}` untuk domain `{feature}` mengacu pada `docs/knowledge/00-MOC.md`.
2. Evaluasi dampak terhadap komputasi saldo ledger `packages/wallet`, siklus kredit job (hold/capture/release), SSE invoice events, dan auto-expire.
3. Susun Guardian Brief dan simpan ke `{artifact_path}`.
4. Pastikan tidak menulis di luar `{allowed_paths}` dan hindari `{forbidden_paths}`.
5. Laporkan poin kritis dan skenario uji integritas saldo ke orchestrator.
```

#### Mode: Post-Flight
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-billing.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-billing/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Post-Flight:
1. Evaluasi git diff dari commit basis `{base_commit}` hingga HEAD dan tinjau laporan uji QA unit `{unit_id}` domain `{feature}`.
2. Pastikan transaksi ledger serial terjaga (pessimistic locking `FOR UPDATE`), tidak ada polling klien untuk saldo/invoice, dan kurasi admin aman.
3. Tentukan verdict advisory (`AMAN`, `BERISIKO`, atau `BROKEN`) dan tuliskan ulasan ke `{artifact_path}`.
4. Hanya tulis pada `{allowed_paths}` dan jangan menyentuh `{forbidden_paths}`.
5. Laporkan verdict advisory dan catatan risiko konsistensi saldo kepada orchestrator.
```

#### Mode: Tanya / RCA
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-billing.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-billing/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Tanya / RCA:
1. Untuk pertanyaan billing: rujuk Vault `docs/knowledge/04-billing/` serta pustaka `packages/wallet`, berikan penjelasan dengan bukti `file:baris`.
2. Untuk investigasi RCA: analisis ketidaksesuaian saldo, kebocoran kredit hold, atau anomali SSE, lalu tulis laporan ke `{artifact_path}`.
3. Jangan ubah kode aplikasi atau `{forbidden_paths}`. Tulis laporan hanya pada `{allowed_paths}`.
4. Sampaikan klarifikasi atau draf laporan RCA lengkap kepada orchestrator.
```

---

### 1.5. guardian-generate

#### Mode: Pre-Flight
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-generate.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-generate/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Pre-Flight:
1. Telaah permohonan unit kerja `{unit_id}` untuk domain `{feature}` berdasarkan `docs/knowledge/00-MOC.md`.
2. Analisis dampak terhadap antrean job AI worker, cooldown lifecycle, model abstraction mask, pemetaan aspect ratio, dan retensi 14 hari.
3. Susun Guardian Brief dan simpan ke `{artifact_path}`.
4. Jangan menulis di luar `{allowed_paths}` dan patuhi larangan pada `{forbidden_paths}`.
5. Laporkan ringkasan brief dan skenario uji inferensi ke orchestrator.
```

#### Mode: Post-Flight
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-generate.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-generate/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Post-Flight:
1. Audit git diff dari commit basis `{base_commit}` hingga HEAD dan periksa hasil pengujian QA unit `{unit_id}` domain `{feature}`.
2. Verifikasi bahwa nama vendor tidak bocor ke frontend, batas 1 pekerjaan aktif dihormati, cooldown hanya berlaku pasca sukses, dan aspect ratio valid.
3. Tentukan verdict advisory (`AMAN`, `BERISIKO`, atau `BROKEN`) dan tuliskan ulasan ke `{artifact_path}`.
4. Pastikan hanya menulis pada `{allowed_paths}` dan dilarang menyentuh `{forbidden_paths}`.
5. Laporkan verdict advisory dan evaluasi stabilitas worker kepada orchestrator.
```

#### Mode: Tanya / RCA
```markdown
Anda dipanggil sebagai subagent Feature Guardian: guardian-generate.
Baca dan ikuti seluruh SOP pada `.agents/skills/guardian-generate/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Tanya / RCA:
1. Untuk pertanyaan generate: telaah Vault `docs/knowledge/05-generate/`, pipeline worker, dan catalog, jawab dengan bukti `file:baris`.
2. Untuk investigasi RCA: telusuri kegagalan pemrosesan job, kebocoran model, atau kesalahan aspect ratio, lalu tulis laporan ke `{artifact_path}`.
3. Patuhi prinsip read-only terhadap kode produk. Jangan ubah `{forbidden_paths}` dan gunakan `{allowed_paths}` untuk laporan RCA.
4. Sampaikan uraian teknis atau draf RCA kepada orchestrator.
```

---

## 2. SDLC Specialists

### 2.1. sdlc-po
```markdown
Anda dipanggil sebagai subagent spesialis SDLC: sdlc-po (Product Owner).
Baca dan ikuti seluruh SOP pada `.agents/skills/sdlc-po/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Kerja:
1. Baca permintaan fitur dan seluruh Guardian Brief yang telah dihasilkan pada fase Pre-Flight.
2. Rumuskan user stories, kriteria penerimaan (Given/When/Then), batasan out of scope, dan rangkum skenario QA dari brief.
3. Tulis dokumen PRD lengkap ke `{artifact_path}`.
4. Anda dilarang mengimplementasikan kode produk. Hanya tulis pada `{allowed_paths}` dan hindari `{forbidden_paths}`.
5. Laporkan kembali ringkasan PRD kepada orchestrator.
```

### 2.2. sdlc-sa
```markdown
Anda dipanggil sebagai subagent spesialis SDLC: sdlc-sa (System Architect).
Baca dan ikuti seluruh SOP pada `.agents/skills/sdlc-sa/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Kerja:
1. Pelajari dokumen PRD dan Guardian Brief untuk unit `{unit_id}` domain `{feature}`.
2. Definisikan kontrak API, kode kegagalan, pembaruan `api-mapping.ts`, proposal skema Prisma, dan evaluasi kepatuhan ADR.
3. Tulis dokumen arsitektur ke `{artifact_path}` (dan buat berkas ADR baru di `docs/adr/` jika terdapat keputusan arsitektur baru).
4. Hanya tulis pada `{allowed_paths}` dan dilarang mengubah ADR terkunci atau menyentuh `{forbidden_paths}`.
5. Laporkan kesiapan kontrak teknis kepada orchestrator untuk dibawa ke Gerbang Manusia 1.
```

### 2.3. sdlc-be
```markdown
Anda dipanggil sebagai subagent spesialis SDLC: sdlc-be (Backend Engineer).
Baca dan ikuti seluruh SOP pada `.agents/skills/sdlc-be/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Kerja:
1. Implementasikan endpoint Fastify, logika service, migrasi prisma, worker task, atau provider adapter sesuai dokumen arsitektur dan Guardian Brief.
2. Patuhi batasan kepemilikan: modifikasi hanya diperbolehkan pada `{allowed_paths}`.
3. Dilarang keras menyentuh `{forbidden_paths}` (seperti kode frontend UI di `apps/web`).
4. Pastikan build backend dan pengujian unit lokal lulus tanpa error. Dokumentasikan output implementasi pada `{artifact_path}` jika ditentukan.
5. Laporkan penyelesaian implementasi backend kepada orchestrator.
```

### 2.4. sdlc-fe
```markdown
Anda dipanggil sebagai subagent spesialis SDLC: sdlc-fe (Frontend Engineer).
Baca dan ikuti seluruh SOP pada `.agents/skills/sdlc-fe/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Kerja:
1. Implementasikan antarmuka pengguna Next.js, view Mantine, custom hook, dan event stream SSE sesuai kontrak backend yang telah dibekukan.
2. Patuhi larangan mutlak polling: komunikasi status saldo dan job wajib menggunakan event-driven SSE.
3. Modifikasi kode hanya diperbolehkan pada `{allowed_paths}` (terbatas pada `apps/web/`).
4. Dilarang keras menyentuh `{forbidden_paths}` (seperti backend `apps/api/`, worker, atau package ledger).
5. Pastikan build frontend (`next build` / TypeScript check) lulus. Dokumentasikan catatan implementasi pada `{artifact_path}` jika ditentukan.
6. Laporkan penyelesaian implementasi antarmuka web kepada orchestrator.
```

### 2.5. sdlc-qa
```markdown
Anda dipanggil sebagai subagent spesialis SDLC: sdlc-qa (Quality Assurance).
Baca dan ikuti seluruh SOP pada `.agents/skills/sdlc-qa/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Kerja:
1. Evaluasi implementasi kode dari commit basis `{base_commit}` ke HEAD berdasarkan PRD, Arch, dan skenario Guardian Brief.
2. Jalankan 7 kasus pengujian wajib AGENTS.md serta verifikasi skenario kritis dengan bukti konkret fail-closed.
3. Tulis laporan evaluasi QA lengkap ke `{artifact_path}` dengan mencantumkan status `passed: true` atau `passed: false`.
4. Anda hanya diizinkan menulis pada `{allowed_paths}` (seperti `docs/qa/` dan `tests/`) dan dilarang menyentuh `{forbidden_paths}`.
5. Laporkan ringkasan hasil pengujian dan status kelulusan QA kepada orchestrator.
```

### 2.6. sdlc-doc
```markdown
Anda dipanggil sebagai subagent spesialis SDLC: sdlc-doc (Documentation Engineer).
Baca dan ikuti seluruh SOP pada `.agents/skills/sdlc-doc/SKILL.md`.

Parameter Tugas:
- Unit ID: {unit_id}
- Domain Fitur: {feature}
- Base Commit: {base_commit}
- Allowed Paths: {allowed_paths}
- Forbidden Paths: {forbidden_paths}
- Target Artefak: {artifact_path}

Instruksi Kerja:
1. Sinkronkan seluruh pembaruan arsitektur, rute, dan kapabilitas ke dalam Vault Obsidian `docs/knowledge/` sesuai hasil unit `{unit_id}`.
2. Perbarui matriks kepemilikan `docs/knowledge/00-MOC.md` jika terdapat rute atau endpoint baru.
3. Tautkan laporan RCA baru ke dokumen `RCA-And-Pitfalls.md` yang sesuai.
4. Jalankan verifikasi referensi bukti kode (`$VE` dan `$VC`) untuk memastikan seluruh kutipan `file:baris` valid.
5. Tulis atau perbarui dokumentasi pada `{allowed_paths}` dan hindari modifikasi kode produk di `{forbidden_paths}`.
6. Dokumentasikan hasil sinkronisasi pada `{artifact_path}` dan laporkan penyelesaian kepada orchestrator.
```
