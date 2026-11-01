---
doc_type: guardian-review
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
feature: home
guardian: guardian-home
date: 2026-11-01
status: Post-Flight Advisory Review
---

# Guardian Review: TASK-20261101-EMAIL-ANTISPAM-FIX — Fitur Home & Telemetry

Tanggal: 2026-11-01 · Guardian: `guardian-home` · Status: Post-Flight Advisory Review

## Verdict (advisory: AMAN | BERISIKO | BROKEN)

**Verdict**: **`AMAN`**

> [!NOTE] Sifat Advisory (D7)
> Hasil review ini bersifat penasihat teknis (*advisory*). Keputusan akhir penerimaan dan penggabungan kode berada pada persetujuan manusia di Gerbang Manusia 2.

- **Ringkasan Evaluasi**:
  Implementasi unit `TASK-20261101-EMAIL-ANTISPAM-FIX` telah dievaluasi secara menyeluruh terhadap basis commit `5c6e501101954fe5fad46a904b857bcca9c2d09f` hingga HEAD, serta diverifikasi silang dengan laporan jaminan mutu di `docs/qa/TASK-20261101-EMAIL-ANTISPAM-FIX.qa-report.md`. Seluruh invariant dan batasan domain Home & Telemetry (`Capabilities-And-Boundaries.md`) serta alur interaksi pengguna (`Journey-Flow.md`) terjaga secara utuh tanpa regresi:
  1. **Keutuhan Etalase Publik & Halaman Hukum**: Beranda utama (`/`, `/landing-page`), daftar paket koin (`/pricing`), syarat & ketentuan (`/terms`), dan kebijakan privasi (`/privacy`) tidak mengalami perubahan kode apapun (`apps/web/` zero touch pada unit ini), menjaga First Load JS sub-500KB (aktual 227 kB) dan desain UI Mantine tanpa inline styles.
  2. **Eliminasi Spam Trap Mendukung Konversi Beranda (Funnel Entry)**: Pembersihan trik manipulatif `font-size: 1px`, `line-height: 1px`, dan kontras rendah `color: #0d0f14` pada preheader layout (`apps/api/src/mail/smtp.ts:95-98`) secara langsung mengamankan funnel masuk/registrasi landing page. Calon pengguna dan pengguna eksisting yang memicu OTP dari modal login/register beranda kini menerima email verifikasi langsung di **Inbox utama** (bebas dari penalti SpamAssassin `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`), mengeliminasi drop-off pengunjung pada etalase depan.
  3. **Sanitasi Header Bantuan RFC 5322 (`FROM_NAME_HAS_EMAIL`)**: Modul helper `formatSupportSenderDisplayName` (`apps/api/src/mail/smtp.ts:57-77`) secara deterministik mengeliminasi karakter `@` dan injection CRLF dari Display Name header `From` (`apps/api/src/mail/smtp.ts:294-296`), sementara alamat email pelanggan asli dipreservasi secara presisi pada header `Reply-To`. Hal ini melindungi reputasi domain `satulabs.id` dari cap spoofing/phishing pada MTA penerima.
  4. **Penyelarasan Hostinger Port 465 SSL/TLS & Timeout Guard**: Penyesuaian transporter Nodemailer ke `smtp.hostinger.com:465` (`apps/api/src/mail/smtp.ts:168-177`) dengan evaluasi deterministik `smtpSecure()` dan batas waktu koneksi (`connectionTimeout: 10000`, `greetingTimeout: 10000`, `socketTimeout: 15000`) menjamin keselarasan FCrDNS dan PTR resmi tanpa membebani atau menggantung thread Fastify.
  5. **Non-Blocking Observability & Keamanan UserActivityLog**: Pemanggilan logging aktivitas audit pelanggan `SUPPORT_REQUEST_SENT` tetap berjalan secara asinkron non-blocking (`void recordUserActivity(...)`) di dalam blok try-catch yang aman (`apps/api/src/auth/service.ts:1984-1995`), sehingga anomali koneksi database atau SMTP tidak pernah menggagalkan respon HTTP 200 kepada pelanggan. Layanan telemetri (`apps/telemetry` port 5050) dan panel admin audit (`/admin/audit`) beroperasi normal tanpa anomali.
  6. **Sterilitas Nama Vendor Upstream**: Seluruh template email transaksional (OTP, verifikasi aktivasi, reset kata sandi, dan bantuan pelanggan) steril 100% dari kebocoran nama model/provider upstream (OpenAI, ByteDance, Flux, Fal, Siray, Wan), merepresentasikan brand kanonik tunggal **SatuLabs** (`satulabs.id`).
  7. **Kualitas Kode & Pengujian Otomatis 100%**: 19/19 pengujian mailer SMTP (`apps/api/src/mail/smtp.test.ts`), 137/137 pengujian backend API, 66/66 pengujian frontend web, 43/43 pengujian worker AI, 255/255 tes monorepo, serta 11/11 kasus verifikasi QA lintas domain lulus secara sempurna tanpa error.

---

## Temuan + Bukti

| # | Kategori (Invariant / Journey / Pitfall / Kontrak) | Tingkat Keparahan (Kritis / Sedang / Rendah) | Deskripsi Temuan | Bukti Kode (`file:baris`) |
|---|---|---|---|---|
| 1 | Invariant (Pembersihan Spam Trap Preheader) | Rendah (Konfirmasi Kepatuhan) | Atribut manipulatif pemicu filter spam `font-size: 1px`, `line-height: 1px`, dan `color: #0d0f14` telah dihapus sepenuhnya dari layout email. Kontainer preheader beralih ke standar modern yang ramah klien email: `<div style="display: none; max-height: 0px; overflow: hidden; mso-hide: all;">`. Menghapus penalti SpamAssassin `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`. | `apps/api/src/mail/smtp.ts:95-98`<br>`apps/api/src/mail/smtp.test.ts:50-62` |
| 2 | Invariant (Sanitasi RFC 5322 Display Name) | Rendah (Konfirmasi Kepatuhan) | Helper `formatSupportSenderDisplayName` membersihkan karakter `@`, CRLF, tanda kutip, dan kurung siku dari Display Name pengirim bantuan. Jika pengguna tidak memiliki nama tampilan, fallback mengambil username prefix sebelum `@` dari email, dengan fallback aman `"Pelanggan SatuLabs"`. Header `Reply-To` tetap presisi mengarah ke email asli pengguna. Menghapus penalti `FROM_NAME_HAS_EMAIL`. | `apps/api/src/mail/smtp.ts:57-77, 294-296`<br>`apps/api/src/mail/smtp.test.ts:99-145, 207-208` |
| 3 | Invariant (Transporter SSL/TLS & Timeout Guard) | Rendah (Konfirmasi Kepatuhan) | Transporter default diarahkan ke `smtp.hostinger.com:465` dengan evaluasi otomatis `smtpSecure()` (bernilai `true` untuk port 465). Dilengkapi batas waktu `connectionTimeout: 10000`, `greetingTimeout: 10000`, dan `socketTimeout: 15000` untuk mencegah thread starvation pada backend Fastify saat gangguan jaringan eksternal. | `apps/api/src/mail/smtp.ts:34-39, 168-177`<br>`apps/api/src/mail/smtp.test.ts:64-97` |
| 4 | Invariant (Non-Blocking Observability & Resilience) | Rendah (Konfirmasi Kepatuhan) | Event `SUPPORT_REQUEST_SENT` pada pengiriman bantuan pengguna tetap diproses secara non-blocking (`void recordUserActivity(...)`) dengan penanganan error internal di `apps/api/src/activity/service.ts:45-48`. Kegagalan koneksi database aktivitas tidak memblokir respon HTTP 200, dan microservice `apps/telemetry` tetap mencatat metrik tanpa beban berlebih. | `apps/api/src/auth/service.ts:1984-1995`<br>`apps/api/src/activity/service.ts:16-49`<br>`apps/api/src/mail/smtp.test.ts:249-255` |
| 5 | Pitfall (Anti-Vendor Leak & Integritas Brand) | Rendah (Konfirmasi Kepatuhan) | Seluruh subjek, body HTML, plaintext alternative, dan footer email transaksional steril dari nama model upstream (`OpenAI`, `Flux`, `Fal.ai`, `Siray`, `Seedance`, `Wan`). Komunikasi secara konsisten hanya membawa identitas brand **SatuLabs** dan link kanonik resmi `https://satulabs.id`. | `apps/api/src/mail/smtp.ts:183-355`<br>`docs/qa/TASK-20261101-EMAIL-ANTISPAM-FIX.qa-report.md:217-226` |
| 6 | Kontrak & Journey (Zero UI Touch & Keutuhan Halaman Publik) | Rendah (Konfirmasi Kepatuhan) | Tidak ada baris kode frontend di `apps/web/` yang dimodifikasi. Halaman landing (`/`, `/landing-page`), harga (`/pricing`), syarat & ketentuan (`/terms`), kebijakan privasi (`/privacy`), serta panel jejak audit (`/admin/audit`) beroperasi normal tanpa regresi visual, layout, maupun fungsional. | `apps/web/app/page.tsx:1-124`<br>`apps/web/app/terms/page.tsx:1-11`<br>`apps/web/app/admin/audit/page.tsx:1-85` |

---

## Rekomendasi

1. **Tindakan Perbaikan Segera**:
   - **Nol Tindakan Pemblokir (*Zero Blockers*)**: Seluruh spesifikasi arsitektur Opsi A, kriteria penerimaan PRD, invariant platform, dan skenario pengujian QA telah terpenuhi secara sempurna.
2. **Mitigasi / Catatan Rilis Operasional**:
   - Pastikan variabel lingkungan `SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, dan `SMTP_USER=noreply@satulabs.id` terpasang pada environment production server.
   - Pastikan konfigurasi DNS publik domain `satulabs.id` (SPF record yang mencakup `include:_spf.mail.hostinger.com`, DKIM TXT record, dan DMARC `v=DMARC1; p=reject;`) telah aktif dan terpropagasi sempurna sesuai panduan DNS opsional.

---

## Pembaruan Vault yang Diperlukan

Tahap doc-sync pasca-Gerbang Manusia 2 disarankan menyelaraskan referensi dokumentasi berikut:
- [ ] `docs/knowledge/01-home/Capabilities-And-Boundaries.md`: Perbarui subbab *Penyelarasan Standar Deliverabilitas Email Lintas Modul* untuk mencantumkan eliminasi preheader spam trap (`font-size: 1px`, `color: #0d0f14`), sanitasi display name RFC 5322 (`formatSupportSenderDisplayName`), dan konfigurasi default Hostinger port 465 SSL.
- [ ] `docs/knowledge/01-home/Journey-Flow.md`: Perbarui diagram alir Journey 1 (Modal Auth Beranda) dan Journey 3 (Bantuan Pelanggan) dengan catatan deliverabilitas Primary Inbox tanpa hambatan penalti SpamAssassin.
- [ ] `docs/knowledge/01-home/RCA-And-Pitfalls.md`: Tambahkan entri pitfall baru mengenai pencegahan jebakan spam `HTML_FONT_LOW_CONTRAST`, `HTML_FONT_TINY`, dan `FROM_NAME_HAS_EMAIL` pada konstruksi email transaksional.
