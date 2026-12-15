---
doc_type: guardian-review
unit_id: TASK-20261029-EMAIL-DELIVERABILITY
guardian: guardian-auth
date: 2026-10-30
verdict: AMAN
---

# Guardian Review: TASK-20261029-EMAIL-DELIVERABILITY — Peningkatan Deliverabilitas Email Transaksional (SPF, rDNS/PTR, DKIM, & Optimasi Template/Header)

Tanggal: 2026-10-30 · Guardian: `guardian-auth` · Status: Post-Flight Advisory Review

## Verdict (advisory: AMAN | BERISIKO | BROKEN)

**Verdict**: **AMAN**

> [!NOTE] Sifat Advisory (D7)
> Hasil review ini bersifat penasihat teknis (*advisory*). Keputusan akhir penerimaan dan penggabungan kode berada pada persetujuan manusia di Gerbang Manusia 2.

- **Ringkasan Evaluasi**:
  Implementasi peningkatan deliverabilitas email transaksional pada domain Autentikasi (`apps/api/src/mail/smtp.ts`, `apps/api/src/mail/smtp.test.ts`, `.env.example`) dan domain pendukung (`apps/worker/src/legal-mailer.ts`, `docs/ops/DNS-CONFIGURATION-GUIDE.md`, `scripts/verify-email-dns.mts`) telah diaudit dan diverifikasi secara menyeluruh. Seluruh invariant keamanan autentikasi, integritas sesi tunggal (`A019`), validasi domain whitelist pendaftaran (`@gmail.com`, `@googlemail.com`, `@yahoo.com`, `@ymail.com`), dan proteksi anti-IDOR tetap utuh tanpa degradasi. Penanganan fallback konfigurasi DKIM terbukti aman dan resilien (tidak melempar `EMAIL_UNAVAILABLE` / `A005` ketika kredensial DKIM tidak diisi di lingkungan lokal/pengujian). Template preheader HTML telah dibersihkan dari atribut spam-trigger `opacity: 0`, teks transaksional telah distandarisasi ke bahasa Indonesia resmi, serta header RFC 5322 (`Reply-To` dan `Message-ID`) tersemat secara presisi pada setiap transmisi email autentikasi. Seluruh 122 uji regresi pada `apps/api` dan 43 uji pada `apps/worker` berhasil lulus dengan status hijau (100% pass).

---

## Temuan + Bukti

| # | Kategori (Invariant / Journey / Pitfall / Kontrak) | Tingkat Keparahan | Deskripsi Temuan | Bukti Kode (`file:baris`) |
|---|---|---|---|---|
| 1 | **Invariant (Preservasi Domain Whitelist Registrasi)** | Rendah (AMAN) | Logika validasi domain resmi email (`@gmail.com`, `@googlemail.com`, `@yahoo.com`, `@ymail.com`) pada `packages/core/src/auth/email.ts` tidak dimodifikasi dan tetap memblokir domain disposable maupun domain publik di luar whitelist dengan kode error `A010` (`INVALID_EMAIL_DOMAIN`). | `packages/core/src/auth/email.ts:43-54`, `apps/api/src/auth/auth-flow.test.ts:31` |
| 2 | **Invariant (Preservasi Sesi Tunggal & Anti-IDOR)** | Rendah (AMAN) | Mekanisme penegakan sesi tunggal `createSingleSession` dan pencegahan login ulang saat memegang sesi aktif (`A019` / HTTP 409) pada `apps/api/src/auth/service.ts` serta pengecekan otorisasi berbasis sesi server `session.user.id` (Anti-IDOR) tetap terjaga 100% tanpa perubahan. | `apps/api/src/auth/service.ts:72-103, 185-194`, `apps/api/src/routes/auth.ts:386-402` |
| 3 | **Pitfall (Graceful DKIM Fallback & Parsing Resilient)** | Rendah (AMAN) | Fungsi `resolveDkimConfig` di `apps/api/src/mail/smtp.ts:78-91` mengecek keberadaan `DKIM_DOMAIN_NAME` dan `DKIM_PRIVATE_KEY`. Jika tidak dikonfigurasi, mengembalikan `undefined` tanpa memicu crash atau throw exception `A005`. Normalisasi newline multiline string (`\n` vs `\\n`) ditangani dengan aman. | `apps/api/src/mail/smtp.ts:78-91, 100-107`, `apps/api/src/mail/smtp.test.ts:5-38` |
| 4 | **Kontrak & Deliverabilitas (Pembersihan Spam Heuristics Preheader)** | Rendah (AMAN) | Atribut CSS `opacity: 0` pada elemen preheader layout email telah dihapus dan digantikan dengan format standar klien email modern (`display: none; max-height: 0px; overflow: hidden; font-size: 1px; line-height: 1px; color: #0d0f14; mso-hide: all;`), mencegah penalti skor spam dari SpamAssassin dan filter Bayes. | `apps/api/src/mail/smtp.ts:29-31`, `apps/api/src/mail/smtp.test.ts:41-51` |
| 5 | **Journey & Copywriting (Standarisasi Bahasa Indonesia)** | Rendah (AMAN) | Subjek, heading HTML, dan plain-text fallback pada email OTP (`sendOtp`), verifikasi akun (`sendVerificationEmail`), dan reset sandi (`sendPasswordResetEmail`) diseragamkan ke bahasa Indonesia resmi ("Kode Verifikasi Masuk - SatuLabs", dsb.), mengeliminasi inkonsistensi bahasa campuran Inggris-Indonesia yang berisiko memicu kecurigaan phishing. | `apps/api/src/mail/smtp.ts:113-142, 148-181, 187-217`, `apps/api/src/mail/smtp.test.ts:53-73` |
| 6 | **Kontrak RFC 5322 (Header Transaksional & Message-ID)** | Rendah (AMAN) | Setiap pengiriman email transaksional menyertakan `replyTo: support@satulabs.id` dan Message-ID kanonik unik `<auth-${tag}-${Date.now()}-${uuid}@satulabs.id>` yang mematuhi RFC 5322 dan domain reputasi `satulabs.id`. | `apps/api/src/mail/smtp.ts:93-95, 109, 137-138, 176-177, 212-213` |
| 7 | **Operasional & Diagnostik (DNS Automation & Panduan Ops)** | Rendah (AMAN) | Disediakan panduan teknis operasional `docs/ops/DNS-CONFIGURATION-GUIDE.md` untuk konfigurasi SPF, rDNS/PTR di Tencent Cloud, serta publikasi record DKIM selector `mail._domainkey`, dilengkapi skrip diagnostik otomatis `scripts/verify-email-dns.mts` untuk memvalidasi status DNS publik secara real-time. | `docs/ops/DNS-CONFIGURATION-GUIDE.md:1-118`, `scripts/verify-email-dns.mts:1-229` |

---

## Rekomendasi

1. **Tindakan Perbaikan Segera**:
   - Tidak ada isu pemblokir pada lapisan kode produk (kode domain Auth sepenuhnya AMAN).
2. **Mitigasi / Catatan Operasional Rilis**:
   - Operator infrastruktur wajib mengeksekusi pendaftaran PTR record IP `43.165.198.116 -> smtp.sumopod.com` pada konsol Tencent Cloud dan memperbarui SPF TXT record di DNS `satulabs.id` (`v=spf1 ip4:43.165.198.116 include:_spf.mail.hostinger.com ~all`) sesuai `docs/ops/DNS-CONFIGURATION-GUIDE.md`.
   - Pasangkan private key DKIM yang telah di-generate ke variabel lingkungan production (`DKIM_DOMAIN_NAME`, `DKIM_KEY_SELECTOR`, `DKIM_PRIVATE_KEY`), kemudian verifikasi menggunakan `pnpm exec tsx scripts/verify-email-dns.mts`.

---

## Pembaruan Vault yang Diperlukan

- [ ] `docs/knowledge/02-auth/Capabilities-And-Boundaries.md`: Perbarui dokumentasi konfigurasi opsional DKIM transporter dan header transaksional RFC 5322.
- [ ] `docs/knowledge/02-auth/Modules-And-Endpoints.md`: Dokumentasikan adapter `apps/api/src/mail/smtp.ts` dengan penambahan method `resolveDkimConfig` dan `generateAuthMessageId`.
- [ ] `docs/knowledge/02-auth/RCA-And-Pitfalls.md`: Catat panduan pencegahan spam trap (larangan `opacity: 0` pada preheader dan kewajiban FCrDNS/DKIM alignment).
