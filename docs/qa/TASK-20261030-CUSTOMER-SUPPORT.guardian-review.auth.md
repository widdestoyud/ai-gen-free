---
doc_type: guardian-review
template_name: guardian-review
unit_id: TASK-20261030-CUSTOMER-SUPPORT
feature: auth
guardian: guardian-auth
date: 2026-10-30
status: Post-Flight Advisory Review
---

# Guardian Review: TASK-20261030-CUSTOMER-SUPPORT — Fitur Autentikasi & Pengguna (Auth)

Tanggal: 2026-10-30 · Guardian: `guardian-auth` · Status: Post-Flight Advisory Review

## Verdict (advisory: AMAN | BERISIKO | BROKEN)

**Verdict**: **AMAN**

> [!NOTE] Sifat Advisory (D7)
> Hasil review ini bersifat penasihat teknis (*advisory*). Keputusan akhir penerimaan dan penggabungan kode berada pada persetujuan manusia di Gerbang Manusia 2.

- **Ringkasan Evaluasi**:
  Implementasi unit `TASK-20261030-CUSTOMER-SUPPORT` pada domain Autentikasi & Pengguna (`auth`) telah diperiksa secara menyeluruh terhadap invariant arsitektur sistem (ADR 0011, ADR 0013, ADR 0014, ADR 0016, ADR 0017, ADR 0018) dan panduan operasional `AGENTS.md`. Seluruh mekanisme pertahanan keamanan bekerja secara sempurna:
  1. **Anti-IDOR & Anti-Spoofing (ADR 0014)**: Identitas pengirim tiket bantuan (`userId`, `email`, `displayName`) diambil mutlak dari sesi server terverifikasi via `userFromCookie` dan `session.user`. Seluruh klaim identitas pada body atau query request diabaikan sepenuhnya.
  2. **Penegakan Sesi Tunggal & Session Binding**: Endpoint `POST /customer/support` menolak request tanpa cookie sesi, sesi tidak valid, akun terblokir (`bannedAt != null`), dan sesi lama yang telah dicabut oleh login perangkat baru dengan respon standar HTTP 401 (`A006`). Halaman `/app/support` diproteksi SSR oleh `AppSectionLayout` (`apps/web/app/app/layout.tsx:8-14`) yang me-redirect pengguna tanpa sesi ke `/`.
  3. **Konfigurasi Rate Limit Terpusat**: Aturan kuota pengiriman tiket bantuan (`maxAttempts: 5`, `windowSeconds: 1800`, `lockoutSeconds: 1800`) dipusatkan di `packages/core/src/config/rate-limit.config.ts` dan ditegakkan secara atomik melalui Redis key `ratelimit:support:user:${userId}`. Percobaan ke-6 ditolak dengan HTTP 429 (`A008`) sebelum menyentuh transport email.
  4. **Deliverabilitas Email, SPF/DKIM/DMARC Alignment & Sanitasi Header/HTML**: Header `From` mempertahankan domain resmi `noreply@satulabs.id` dengan display name pelanggan yang telah disanitasi dari karakter injeksi, header `Reply-To` mengarah langsung ke email pelanggan, `messageId` kanonik RFC 5322 bertanda tangan kriptografis DKIM, dan pesan di-*escape* secara menyeluruh guna mencegah HTML/XSS injection di klien email support.
  5. **Observabilitas Non-Blocking**: Pencatatan jejak audit `SUPPORT_REQUEST_SENT` ke tabel `UserActivityLog` berjalan secara *non-blocking* (`void recordUserActivity(...)`), sehingga kegagalan pencatatan audit tidak pernah membatalkan pengiriman bantuan pelanggan.
  6. **Kualitas Pengujian**: 7 skenario unit test API (`src/auth/support.test.ts`), 8 test mailer (`src/mail/smtp.test.ts`), seluruh 134 API test suite, 66 Web test suite, dan production build Next.js 15 berhasil lulus 100% tanpa catatan kesalahan.

---

## Temuan + Bukti

| # | Kategori (Invariant / Journey / Pitfall / Kontrak) | Tingkat Keparahan (Kritis / Sedang / Rendah) | Deskripsi Temuan | Bukti Kode (`file:baris`) |
|---|---|---|---|---|
| 1 | **Invariant**: Anti-IDOR & Anti-Spoofing (ADR 0014) | Informatif (Kepatuhan Penuh) | Identitas pelanggan pada `POST /customer/support` diekstraksi mutlak dari sesi server `session.user`. Parameter klaim penyamaran dari klien (`email`, `userId`, `displayName`, `points`, `amount`) tidak dibaca dan tidak dipercayai. | `apps/api/src/routes/auth.ts:648-691`<br>`apps/api/src/auth/service.ts:1928-1950`<br>`apps/api/src/auth/support.test.ts:281-326` |
| 2 | **Invariant**: Sesi Tunggal & Penolakan Tanpa Sesi | Informatif (Kepatuhan Penuh) | Request tanpa sesi, sesi kedaluwarsa, sesi yang dicabut oleh login perangkat baru (`createSingleSession`), atau akun dengan `bannedAt != null` secara konsisten ditolak dengan HTTP 401 dan kode error `A006`. Akses langsung browser ke `/app/support` di-redirect ke `/`. | `apps/api/src/routes/auth.ts:648-657`<br>`apps/web/app/app/layout.tsx:8-14`<br>`apps/api/src/auth/support.test.ts:178-223` |
| 3 | **Invariant**: Rate Limit Terpusat (5x / 30m) | Informatif (Kepatuhan Penuh) | Konfigurasi kuota 5x/30m terdaftar di `RateLimitConfig.supportRequest`. Validasi input (enum 5 kategori & panjang pesan 10–2.000 karakter) dijalankan terlebih dahulu, sehingga request tidak valid (HTTP 400 `E002`) tidak mengurangi kuota rate limit pelanggan. Request ke-6 memicu HTTP 429 `A008` tanpa memanggil mailer. | `packages/core/src/config/rate-limit.config.ts:112-130`<br>`apps/api/src/routes/auth.ts:668-678`<br>`apps/api/src/auth/service.ts:1952-1960`<br>`apps/api/src/auth/support.test.ts:225-279, 328-384` |
| 4 | **Kontrak & Deliverabilitas**: Sanitasi Header & DKIM Alignment | Informatif (Kepatuhan Penuh) | Header `From: "<cleanUserEmail> via SatuLabs" <noreply@satulabs.id>` menjaga envelope address resmi untuk kelulusan SPF/DKIM/DMARC. Header `Reply-To` mengarah ke email pelanggan. `sanitizeHeaderToken` membersihkan `\r\n"<>\`, `escapeHtml` mencegah HTML injection, dan penandatanganan DKIM diintegrasikan via `resolveDkimConfig`. Kegagalan SMTP dipetakan ke HTTP 503 `A005`. | `apps/api/src/mail/smtp.ts:13-32, 107-136, 249-317`<br>`apps/api/src/mail/smtp.test.ts:98-166` |
| 5 | **Kontrak**: Payload JSON Body Murni (ADR 0016) | Informatif (Kepatuhan Penuh) | Parameter `category` dan `message` wajib dikirimkan dalam JSON body `POST /customer/support`. Pengiriman melalui query string dengan body kosong ditolak HTTP 400 `E002`. | `apps/api/src/routes/auth.ts:659-678`<br>`apps/api/src/auth/support.test.ts:265-274` |
| 6 | **Arsitektur Web**: Pemisahan BFF Proxy & Hook Controller | Informatif (Kepatuhan Penuh) | Route BFF `/api/support` memproksi ke Fastify backend via `proxyFastify(req, resolveBackendPath("/api/support", "POST"), "user")`. Controller logika diisolasi di `useSupport` hook, view bebas inline style `style={{ ... }}` (ADR 0011), dan navigasi ditaruh tepat di bawah menu Bahasa pada `AppWorkspace`. | `apps/web/lib/api-mapping.ts:365-376`<br>`apps/web/app/api/support/route.ts:1-10`<br>`apps/web/hooks/use-support.ts:1-135`<br>`apps/web/views/app/support/support-view.tsx:1-178`<br>`apps/web/components/app-workspace.tsx:283-294` |

---

## Rekomendasi

1. **Tindakan Perbaikan Segera**:
   - Tidak ada tindakan perbaikan yang diperlukan (*Zero blocker/Zero defect*). Seluruh invariant keamanan domain Auth dan kriteria penerimaan PRD telah terpenuhi secara solid.

2. **Mitigasi / Catatan Rilis**:
   - Pastikan variabel lingkungan `SUPPORT_EMAIL` dikonfigurasi pada environment produksi (default fallback yang berlaku adalah `support@satulabs.id`).
   - Pastikan konfigurasi kunci privat DKIM (`DKIM_DOMAIN_NAME`, `DKIM_KEY_SELECTOR`, `DKIM_PRIVATE_KEY`) terpasang pada runner produksi SMTP agar tanda tangan kriptografis DKIM pada email keluhan pelanggan terverifikasi 100% valid oleh server penerima.

---

## Pembaruan Vault yang Diperlukan

Tahap *Doc Sync* (`sdlc-doc`) disarankan memperbarui dokumen pengetahuan domain `auth` sebagai berikut:
- [x] `docs/knowledge/02-auth/Modules-And-Endpoints.md`: Mendaftarkan endpoint `POST /customer/support` (alias `/api/support`) sebagai endpoint bantuan pelanggan terautentikasi anti-IDOR dengan rate limit 5x / 30m.
- [x] `docs/knowledge/02-auth/Journey-Flow.md`: Menambahkan langkah pengaduan pelanggan pada matriks journey pelanggan terautentikasi (`/app/support` -> `POST /customer/support` -> email `EmailPort` & audit log).
- [x] `docs/knowledge/02-auth/Capabilities-And-Boundaries.md`: Mencatat aturan `RateLimitConfig.supportRequest` (5x per 1800s) serta kode respon `AuthResponses.errors.SUPPORT_INVALID_PAYLOAD` (`E002`) dan `AuthResponses.success.SUPPORT_REQUEST_SENT` (`200 OK`).
- [ ] `docs/knowledge/02-auth/RCA-And-Pitfalls.md`: Mencatat catatan best practice mitigasi pencegahan DMARC failure (menjaga envelope address domain SatuLabs dan meletakkan alamat pelanggan di `Reply-To` dan display name).
