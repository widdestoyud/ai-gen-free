---
doc_type: guardian-review
template_name: guardian-review
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
feature: auth
guardian: guardian-auth
date: 2026-11-01
status: Post-Flight Advisory Review
---

# Guardian Review: `TASK-20261101-EMAIL-ANTISPAM-FIX` — Fitur Autentikasi & Pengguna (Auth)

Tanggal: 2026-11-01 · Guardian: `guardian-auth` · Status: Post-Flight Advisory Review

## Verdict (advisory: AMAN | BERISIKO | BROKEN)

**Verdict**: **AMAN**

> [!NOTE] Sifat Advisory (D7)
> Hasil review ini bersifat penasihat teknis (*advisory*). Keputusan akhir penerimaan dan penggabungan kode berada pada persetujuan manusia di Gerbang Manusia 2.

- **Ringkasan Evaluasi**:
  Implementasi perbaikan pada adapter SMTP mailer (`apps/api/src/mail/smtp.ts`), unit test (`apps/api/src/mail/smtp.test.ts`), dan template environment (`.env.example`) berhasil menuntaskan akar masalah penalti spam filter (SpamAssassin `HTML_FONT_LOW_CONTRAST`, `HTML_FONT_TINY`, dan `FROM_NAME_HAS_EMAIL`) tanpa menimbulkan regresi sedikit pun pada invariant domain Autentikasi & Pengguna. Seluruh 7 invariant platform wajib (`AGENTS.md`), penegakan sesi tunggal (*single session* `A019`), whitelist domain email resmi, kebijakan kekuatan kata sandi, batas laju (*rate limiting*) OTP, alur verifikasi email/reset sandi, dan proteksi anti-IDOR server-side tetap beroperasi 100% stabil dan terverifikasi melalui test suite otomatis monorepo (137/137 pass di API, 255/255 pass di monorepo).

---

## Temuan + Bukti

| # | Kategori (Invariant / Journey / Pitfall / Kontrak) | Tingkat Keparahan (Kritis / Sedang / Rendah) | Deskripsi Temuan | Bukti Kode (`file:baris`) |
|---|---|---|---|---|
| 1 | **Invariant Anti-Spam (Preheader)** | Rendah *(Penyempurnaan Positif)* | Atribut CSS pemicu spam filter `font-size: 1px`, `line-height: 1px`, dan `color: #0d0f14` berhasil dihilangkan sepenuhnya dari wrapper preheader `renderEmailLayout`. Digantikan dengan kontainer standar modern `display: none; max-height: 0px; overflow: hidden; mso-hide: all;`. Mengeliminasi penalti SpamAssassin `HTML_FONT_LOW_CONTRAST` (~2.0) dan `HTML_FONT_TINY` (~1.0) pada seluruh email transaksional (`sendOtp`, `sendVerificationEmail`, `sendPasswordResetEmail`, `sendSupportEmail`). | `apps/api/src/mail/smtp.ts:95-98`<br>`apps/api/src/mail/smtp.test.ts:50-62` |
| 2 | **Kontrak & Anti-Spam (Header Display Name)** | Rendah *(Penyempurnaan Positif)* | Helper `formatSupportSenderDisplayName` mengekstrak identitas pengirim bantuan tanpa karakter `@` (misalnya `"Budi Santoso via SatuLabs"` atau fallback username prefix `"budi.santoso via SatuLabs"`). Mengeliminasi penalti SpamAssassin `FROM_NAME_HAS_EMAIL` (~1.8). Header `Reply-To` tetap mempertahankan email asli pelanggan secara presisi sehingga balasan tim operasional langsung mengarah ke pengguna. | `apps/api/src/mail/smtp.ts:57-77, 294-296`<br>`apps/api/src/mail/smtp.test.ts:99-145, 207-208` |
| 3 | **Invariant Transporter (SSL/TLS & FCrDNS)** | Rendah *(Penyempurnaan Positif)* | Helper `smtpSecure()` secara deterministik mengevaluasi `true` saat port bernilai 465 atau `SMTP_SECURE=true`. Default transporter diarahkan ke `smtp.hostinger.com:465` dengan timeout guard lengkap (`connectionTimeout: 10000`, `greetingTimeout: 10000`, `socketTimeout: 15000`) untuk mencegah thread hanging. Menjamin keselarasan FCrDNS dan PTR Hostinger. | `apps/api/src/mail/smtp.ts:34-39, 168-177`<br>`apps/api/src/mail/smtp.test.ts:64-97` |
| 4 | **Keamanan Header (Anti-Injection CRLF)** | Rendah *(Verifikasi Terjaga)* | Fungsi `sanitizeHeaderToken` dan pembersihan Display Name membersihkan seluruh karakter kontrol `\r`, `\n`, `"`, `<`, `>`, `\`, dan `@`. Nilai input dari pengguna tidak dapat memicu Header Injection, SMTP splitting, atau eksploitasi MIME. | `apps/api/src/mail/smtp.ts:13-15, 62`<br>`apps/api/src/mail/smtp.test.ts:130-134, 169-172` |
| 5 | **Invariant Domain Auth & Single Session (`A019`)** | Rendah *(Verifikasi Terjaga)* | Seluruh invariant domain Auth tidak disentuh dan tetap ditegakkan: pencegahan multi-sesi aktif `ALREADY_LOGGED_IN` (`A019`), kebijakan password (min 8 karakter, 1 uppercase, 1 angka), whitelist domain email (`@gmail.com`, `@yahoo.com`, `@ymail.com`), rate limit OTP (3x per 30m, lockout 3 salah `A004`), dan anti-IDOR server-side binding (`session.user.id`). | `apps/api/src/auth/service.ts:185-194, 550, 787-805, 1952-1960`<br>`apps/api/src/routes/auth.ts:659-678` |
| 6 | **Resilience & Error Mapping (`A005`)** | Rendah *(Verifikasi Terjaga)* | Kegagalan transporter SMTP pada transmisi email (misal koneksi ditolak atau timeout) ditangkap dengan aman, dicatat ke error log, dan dipetakan secara deterministik ke respon HTTP 503 dengan kode error `A005` (`EMAIL_UNAVAILABLE`). Tidak ada kredensial (`SMTP_PASS`) yang bocor ke respon JSON klien. | `apps/api/src/auth/service.ts:1975-1982`<br>`apps/api/src/auth/support.test.ts:152-166` |

---

## Rekomendasi

1. **Tindakan Perbaikan Segera**:
   - **Nihil**: Seluruh implementasi kode telah memenuhi standar arsitektur (ADR 0012, ADR 0014, ADR 0016), seluruh test suite lulus 100%, dan tidak ada cacat fungsional yang memerlukan perbaikan kode tambahan sebelum penggabungan.

2. **Mitigasi / Catatan Rilis**:
   - **Verifikasi Variabel Lingkungan di Server Staging/Produksi**: Pastikan file `.env` di lingkungan produksi telah terisi dengan kredensial Hostinger aktif: `SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER=noreply@satulabs.id`, dan `SMTP_PASS=<password_resmi>`.
   - **Pemantauan Reputasi Pengirim Pasca-Rilis**: Pantau log deliverabilitas pada panel kontrol Hostinger dan Google Postmaster Tools untuk memverifikasi kenaikan metrik inbox placement dan penurunan drastis penandaan spam pada pengguna Yahoo Mail dan Gmail.

---

## Pembaruan Vault yang Diperlukan

Tahap `sdlc-doc` (Documentation & Vault Sync) direkomendasikan memperbarui catatan Vault domain Auth berikut:
- [ ] `docs/knowledge/02-auth/Capabilities-And-Boundaries.md`:
  - Perbarui butir 8 ("Tidak Boleh Dilakukan"): Ubah larangan trik CSS preheader dari aturan lama (`font-size: 1px; line-height: 1px; color: #0d0f14;`) menjadi aturan baru anti-spam (`display: none; max-height: 0px; overflow: hidden; mso-hide: all;` tanpa teks 1px atau warna background identik).
  - Perbarui butir 14 ("Bisa Dilakukan"): Perbarui spesifikasi header `From` pada tiket bantuan dari format lama `"<cleanEmail> via SatuLabs"` menjadi format tersanitasi `"${senderDisplayName}" <${envelopeAddress}>` yang bebas karakter `@` (`FROM_NAME_HAS_EMAIL` fix).
- [ ] `docs/knowledge/02-auth/RCA-And-Pitfalls.md`:
  - Perbarui pitfall 6 ("Email Transaksional Masuk Folder Spam"): Catat pembersihan preheader 1px / `#0d0f14` dan eliminasi penalti `FROM_NAME_HAS_EMAIL` via `formatSupportSenderDisplayName`.
  - Perbarui pitfall 7 ("Kegagalan DMARC Alignment & Header Spoofing"): Selaraskan dokumentasi format Display Name pengirim bantuan dengan implementasi baru.
