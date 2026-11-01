---
doc_type: guardian-review
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
feature: generate
guardian: guardian-generate
date: 2026-11-01
verdict: AMAN
---

# Guardian Review: TASK-20261101-EMAIL-ANTISPAM-FIX — Fitur Studio AI, Eksekusi Job & Media Library (Generate)

Tanggal: 2026-11-01 · Guardian: `guardian-generate` · Status: Post-Flight Advisory Review

## Verdict (advisory: AMAN | BERISIKO | BROKEN)

**Verdict**: **AMAN**

> [!NOTE] Sifat Advisory (D7)
> Hasil review ini bersifat penasihat teknis (*advisory*). Keputusan akhir penerimaan dan penggabungan kode berada pada persetujuan manusia di Gerbang Manusia 2.

- **Ringkasan Evaluasi**:
  Seluruh batasan dan invariant domain Studio AI, Eksekusi Job, dan Media Library terbukti terjaga secara utuh (100% aman dan terisolasi). Perubahan implementasi pada unit `TASK-20261101-EMAIL-ANTISPAM-FIX` murni terkonsentrasi pada adapter SMTP mailer (`apps/api/src/mail/smtp.ts`), test suite terkait (`apps/api/src/mail/smtp.test.ts`), serta konfigurasi lingkungan (`.env.example`) sesuai prinsip ADR 0012.
  Tidak ada modifikasi pada kode Studio AI (`apps/web/views/app/generate/`), Galeri Media (`apps/web/views/app/library/`), antrean BullMQ inferensi AI visual (`apps/worker/src/process-job.ts`), maupun logika siklus kredit koin (*hold/capture/release*). Pengujian QA memverifikasi kelulusan penuh 255/255 tes monorepo (termasuk 43/43 tes worker dan 137/137 tes API), serta penegakan mutlak 7 invariant wajib platform `AGENTS.md`.

---

## Temuan + Bukti

| # | Kategori (Invariant / Journey / Pitfall / Kontrak) | Tingkat Keparahan | Deskripsi Temuan | Bukti Kode (`file:baris`) |
|---|---|---|---|---|
| 1 | **Invariant (Isolasi Mutlak Antrean Inferensi AI BullMQ)** | Rendah (AMAN) | Antrean inferensi visual BullMQ `generate` pada `apps/worker/src/index.ts` dan pemrosesan `process-job.ts` berjalan sepenuhnya independen dari siklus transmisi email SMTP. Penyelarasan Hostinger port 465 SSL/TLS tidak mengubah maupun memperlambat event-loop worker inferensi. | `apps/worker/src/index.ts:1-50`, `apps/worker/src/process-job.ts:390-440` |
| 2 | **Invariant (Batas 1 Job Aktif & Tolakan HTTP 409)** | Rendah (AMAN) | Aturan ketat 1 job aktif per pengguna (`B001` `JOB_IN_PROGRESS`) dipertahankan tanpa regresi. Submission paralel dari dua tab berbeda tetap menggagalkan job kedua dengan HTTP 409, terverifikasi pada suite pengujian katalog dan worker. | `apps/api/src/jobs/catalog.test.ts:18-35`, `apps/worker/src/process-job.test.ts:40-75` |
| 3 | **Invariant (Siklus Kredit Hold/Capture/Release & Cooldown)** | Rendah (AMAN) | Mekanisme *hold* saat submit, *capture* idempoten saat job berhasil, dan *release* saldo utuh tanpa penalti cooldown saat job gagal tetap terjaga 100%. Unit ini mencatatkan *zero touch* terhadap tabel `Wallet` maupun `LedgerEntry`. | `apps/worker/src/process-job.test.ts:65-85`, `apps/api/src/auth/service.ts:1932-1996` |
| 4 | **Kontrak & Journey (Tiket Bantuan Kategori `generate`)** | Rendah (AMAN) | Klasifikasi tiket keluhan inferensi `category: "generate"` (*"Render & Pemotongan Saldo"*) pada `SUPPORT_CATEGORY_LABELS` tetap utuh. Sanitasi `formatSupportSenderDisplayName` berhasil menghapus karakter `@` dari Display Name pengirim, mencegah penalti MTA `FROM_NAME_HAS_EMAIL`, sembari menjaga keaslian email pengguna di header `Reply-To`. Pengguna yang menyertakan ID Job pengerjaan dapat mengirimkan keluhan secara lancar ke `support@satulabs.id`. | `apps/api/src/mail/smtp.ts:8, 57-77, 290-310`, `apps/api/src/mail/smtp.test.ts:100-145, 207-250` |
| 5 | **Invariant (Kerahasiaan Mutlak Model & Vendor Upstream)** | Rendah (AMAN) | Seluruh template email transaksi (OTP, verifikasi akun, reset password) dan pengaduan bantuan pelanggan diaudit 100% bebas dari kebocoran nama vendor upstream (OpenAI, Fal.ai, Siray, ByteDance, Flux, Seedance, Wan, dll.). Seluruh komunikasi email secara konsisten membawa merek tunggal **SatuLabs** (`satulabs.id`). | `apps/api/src/mail/smtp.ts:95-165, 290-335`, `docs/qa/TASK-20261101-EMAIL-ANTISPAM-FIX.qa-report.md:217-226` |
| 6 | **Mitigasi Pitfall (Timeout Guard Transporter SMTP)** | Rendah (AMAN) | Konfigurasi nodemailer diperkaya dengan batas waktu eksplisit `connectionTimeout: 10000`, `greetingTimeout: 10000`, dan `socketTimeout: 15000`. Hal ini mencegah potensi hanging koneksi TCP SSL yang dapat memblokir Fastify saat pengguna mengirim formulir dukungan. | `apps/api/src/mail/smtp.ts:172-175`, `apps/api/src/mail/smtp.test.ts:64-97` |
| 7 | **Kontrak (Pembersihan Preheader Anti-Spam)** | Rendah (AMAN) | Elemen preheader email lama yang menggunakan `font-size: 1px`, `line-height: 1px`, dan `color: #0d0f14` telah diganti dengan pola aman filter spam MTA: `<div style="display: none; max-height: 0px; overflow: hidden; mso-hide: all;">`. Hal ini membebaskan email OTP masuk Studio AI dari penalti `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`. | `apps/api/src/mail/smtp.ts:95-98`, `apps/api/src/mail/smtp.test.ts:50-62` |

---

## Rekomendasi

1. **Tindakan Perbaikan Segera**:
   - Tidak ada isu teknis yang memblokir (*blocker*). Domain Studio AI dan Eksekusi Job inferensi berada dalam kondisi stabil dan siap untuk Gerbang Manusia 2 (*Human Gate 2*).
2. **Mitigasi / Catatan Rilis**:
   - Pastikan variabel lingkungan `SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, dan `SMTP_USER=noreply@satulabs.id` terpasang di server produksi, serta record DNS SPF, DKIM (`satulabs._domainkey`), dan DMARC telah dipropagasi untuk menjamin deliverabilitas email OTP masuk ke inbox utama tanpa jeda.

---

## Pembaruan Vault yang Diperlukan

- [x] Tidak ada pembaruan arsitektural internal pada `docs/knowledge/05-generate-library/` karena unit kerja ini merupakan perbaikan adapter email transaksional di domain autentikasi/infrastruktur (ADR 0012) yang tidak mengubah spesifikasi inferensi, rasio aspek kanonik, maupun galeri perpustakaan.
