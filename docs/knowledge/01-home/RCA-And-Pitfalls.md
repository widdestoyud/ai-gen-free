---
feature: home
guardian: guardian-home
doc_type: rca
source_commit: 5c6e501
updated: 2026-11-01
tags: [guardian/home, doc/rca]
---

# Riwayat RCA & Pitfalls: Home & Telemetry

Dokumen ini mencatat daftar potensi kesalahan teknis (*known pitfalls*), riwayat insiden akar masalah (*Root Cause Analysis*), serta panduan langkah demi langkah (*playbook*) untuk menelusuri kerusakan pada domain Home & Telemetry.

---

## Known Pitfalls

1. **Login Redirect Bounce ke Landing Page (`/`)**:
   - *Gejala*: Pengguna yang sudah berhasil memasukkan kredensial dan OTP tetap terlempar kembali ke beranda `/` alih-alih masuk ke `/app/generate`.
   - *Penyebab*: Server component pada `apps/web/app/page.tsx:18-21` memanggil `loadCustomerProfile()`, namun fungsi `fetchUserApi()` di `apps/web/lib/server-api.ts:93-115` tidak meneruskan header kontekstual (`user-agent`, `x-forwarded-for`, IP klien) dari `next/headers`, sehingga backend menganggap permintaan tidak valid atau sesi tidak terdeteksi.
   - *Pencegahan*: Selalu pastikan seluruh helper pemanggilan API di server component menggunakan `getForwardHeaders()` dan meneruskan cookie sesi secara lengkap (`apps/web/lib/server-api.ts:66-71`).

2. **Kebocoran Identitas Vendor Upstream AI**:
   - *Gejala*: Munculnya nama model OpenAI, Midjourney, Fal.ai, Siray, Wan, atau Flux di teks promosi, kartu galeri, atau respons API publik.
   - *Penyebab*: Penambahan kartu fitur atau galeri inspirasi baru di `apps/web/views/landing/components/landing-models.tsx:1-170` yang menyalin prompt mentah atau nama engine dari backend tanpa proses kurasi teks publik.
   - *Pencegahan*: Patuhi invariant arsitektur pada `AGENTS.md:52-57`. Gunakan selalu penamaan model abstrak internal (`t2i-standard`, `video-standard`) untuk konsumsi antarmuka publik.

3. **Operasi Bisnis Terhambat Akibat Kegagalan Activity Logging**:
   - *Gejala*: Fitur submit job, login, atau pembelian koin mendadak gagal (*throw error 500*) saat traffic tinggi.
   - *Penyebab*: Fungsi `recordUserActivity` dipanggil secara sinkron atau melempar exception yang tidak tertangkap ketika tabel `UserActivityLog` mengalami lock atau degradasi I/O.
   - *Pencegahan*: Fungsi `recordUserActivity` wajib selalu dibungkus blok try-catch internal dan dijalankan secara fire-and-forget tanpa menunggu unhandled rejection (`apps/api/src/activity/service.ts:45-48`).

4. **Slicing Data Audit Log di Memori Browser (Pelanggaran ADR 0018)**:
   - *Gejala*: Halaman `/admin/audit` terasa sangat lambat atau browser mengalami out-of-memory ketika volume log sistem membesar.
   - *Penyebab*: Pengambilan data audit log dilakukan tanpa limit database lalu dipotong (*slice*) di sisi frontend.
   - *Pencegahan*: Gunakan selalu paginasi database `take` dan `skip` dengan composite indexing pada `prisma/schema.prisma:326-328` dan integrasikan ke komponen Mantine Pagination (`apps/web/views/admin/audit/components/audit-list.tsx:32-212`).

5. **Looping Modal Autentikasi pada Alur Checkout Paket (`/#pricing`)**:
   - *Gejala*: Pengguna non-login yang memilih paket di landing page dan diarahkan ke checkout terperangkap dalam modal login berulang kali.
   - *Penyebab*: Kehilangan parameter referer atau state paket `packageId` saat transisi autentikasi berlangsung.
   - *Pencegahan*: Pastikan tombol pemilihan paket di `apps/web/views/landing/landing-view.tsx:70-72` meneruskan `packageId` secara eksplisit pada query route `/checkout?packageId=...`.

6. **Email Siaran Hukum Masuk Folder SPAM atau Ditolak Klien Email (HTML-Only & Ketiadaan RFC 8058 Headers)**:
   - *Gejala*: Pengiriman email pemberitahuan pembaruan hukum resmi (`terms`, `privacy`, `upload-policy`) masuk ke folder SPAM / Junk pada akun pengguna Gmail dan Yahoo, atau diblokir oleh filter reputasi penyedia email.
   - *Penyebab*: Email siaran dikirim hanya dalam format HTML tanpa padanan teks polos (*missing MIME text/plain fallback*), tidak menyertakan header One-Click Unsubscribe standar industri RFC 8058 (`List-Unsubscribe` dan `List-Unsubscribe-Post: List-Unsubscribe=One-Click`), serta tidak memiliki `Message-ID` kanonik terstandarisasi domain `@satulabs.id` atau penandatanganan DKIM.
   - *Pencegahan*:
     - Wajib menyertakan badan email alternatif teks polos (`text`) mendampingi `html` pada pemanggilan `transporter.sendMail` (`apps/worker/src/legal-mailer.ts:64-65, 133-134`).
     - Wajib menyematkan header RFC 8058: `List-Unsubscribe: <https://satulabs.id/terms>`, `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, serta `Precedence: bulk` (`apps/worker/src/legal-mailer.ts:135-139`).
     - Sematkan `replyTo: support@satulabs.id` dan format unik kanonik `messageId: <legal-${slug}-${Date.now()}-${uuid}@satulabs.id>` (`apps/worker/src/legal-mailer.ts:54, 66, 130-131`).
     - Aktifkan penandatanganan DKIM otomatis pada transporter worker via `resolveDkimConfig` (`apps/worker/src/legal-mailer.ts:17-30, 45-52`).

7. **Email Transaksional Beranda Masuk Folder Spam (Jebakan Preheader Low-Contrast, Tiny Font, & Display Name Has Email)**:
   - *Gejala*: Pengunjung yang mendaftar atau masuk dari modal auth beranda tidak menerima email OTP atau verifikasi di kotak masuk utama (masuk folder Spam/Junk akun @gmail.com dan @yahoo.com).
   - *Penyebab*: Manipulasi CSS preheader `font-size: 1px`, `color: #0d0f14` identik dengan latar belakang yang memicu aturan SpamAssassin `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`, serta kemunculan karakter `@` pada Display Name pengirim bantuan (`FROM_NAME_HAS_EMAIL`).
   - *Pencegahan*: Gunakan kontainer preheader tersembunyi standar modern `display: none; max-height: 0px; overflow: hidden; mso-hide: all;` (`apps/api/src/mail/smtp.ts:96-98`), sanitasi Display Name via `formatSupportSenderDisplayName` (`apps/api/src/mail/smtp.ts:57-77`), dan gunakan relay resmi Hostinger port 465 SSL/TLS (`apps/api/src/mail/smtp.ts:34-39, 168-177`).

---

## Riwayat RCA

Berikut adalah arsip insiden nyata terdokumentasi yang terkait erat dengan domain Home & Telemetry:

- [[../../rca/RCA-2026-10-09-LOGIN-REDIRECT-BOUNCE.md|RCA: Login & OTP Redirect Bounce ke Landing Page]]
  - *Deskripsi*: Pengguna yang login mental kembali ke `/` karena server component Next.js tidak meneruskan forward headers ke Fastify API backend.
  - *Solusi & Bukti*: Penambahan forward headers kontekstual pada `apps/web/lib/server-api.ts:66-71` dan pemeriksaan sesi server di `apps/web/app/page.tsx:16-22`.
- [[../../rca/RCA-2026-10-09-UNAUTHENTICATED-CHECKOUT-LOGIN-LOOP.md|RCA: Unauthenticated Checkout Login Loop]]
  - *Deskripsi*: Pengguna belum login yang memilih paket di section pricing landing page terjebak loop modal login saat dialihkan ke alur checkout.
  - *Solusi & Bukti*: Standardisasi transisi navigasi paket dari `apps/web/views/landing/landing-view.tsx:70-72` menuju alur checkout mandiri di `apps/web/app/checkout/page.tsx:1-24`.
- [[../../rca/rca-database-error-disclosure.md|RCA: Database Error Disclosure]]
  - *Deskripsi*: Stack trace dan detail struktur database PostgreSQL bocor ke klien publik saat terjadi kegagalan query.
  - *Solusi & Bukti*: Standardisasi format respon error terpusat dan pencegahan ekspos error mentah di seluruh layer controller backend Fastify (`packages/core/src/errors.ts:45-53`).

---

## Playbook Telusur

Jika terdapat laporan bahwa landing page rusak, modal tidak terbuka, audit log kosong, atau terjadi bouncing, ikuti 4 langkah telusur terstruktur berikut:

### Langkah 1: Investigasi Sisi Klien (Browser / Next.js Client)
1. Periksa berkas view `apps/web/views/landing/landing-view.tsx:25-40` dan hook controller `apps/web/hooks/use-landing-page.ts:8-45`.
2. Buka DevTools Browser Console dan Network Tab:
   - Amati apakah terdapat JavaScript runtime error yang menghentikan rendering Mantine.
   - Amati URL address bar: jika terdapat parameter `?error=...`, verifikasi apakah fungsi pembersih URL di `apps/web/hooks/use-landing-page.ts:24-35` berhasil mengeksekusi `window.history.replaceState`.

### Langkah 2: Investigasi Server Component & Forward Headers
1. Buka `apps/web/app/page.tsx:15-27` dan periksa eksekusi `auth()` serta `loadCustomerProfile()`.
2. Periksa apakah panggilan `fetchUserApi` di `apps/web/lib/server-api.ts:93-115` menerima cookie `session` dan berhasil mengembalikan profil pengguna.
3. Jika respons adalah `null` atau `401`, pastikan forward headers (`x-forwarded-for`, `user-agent`) tidak tereduksi oleh proxy reverse internal.

### Langkah 3: Investigasi API Backend Core (`apps/api`)
1. Jika permasalahan terjadi pada halaman audit log admin (`/admin/audit`), periksa handler `handleListAudit` di `apps/api/src/routes/admin.ts:548-566`.
2. Periksa service `listAuditLogs` di `apps/api/src/admin/service.ts:708-755` untuk memastikan query `prisma.auditLog.findMany` tidak mengalami timeout atau kesalahan parameter sorting.
3. Periksa logger aktivitas pengguna di `apps/api/src/activity/service.ts:16-49` untuk memastikan record baru tersimpan ke tabel `UserActivityLog` (`prisma/schema.prisma:394-413`).

### Langkah 4: Investigasi Observabilitas Telemetry (`apps/telemetry`)
1. Buka service telemetry di `http://localhost:5050` atau periksa endpoint `GET /health` (`apps/telemetry/src/index.ts:31-33`).
2. Panggil endpoint pencarian log `GET /api/logs?level=error&limit=20` (`apps/telemetry/src/index.ts:122-163`) untuk melihat entri kegagalan terbaru di seluruh kontainer.
3. Periksa status sinkronisasi file log melalui `GET /api/logs/sync-status` (`apps/telemetry/src/index.ts:299-301`) dan verifikasi daemon background `startLogWatcher` (`apps/telemetry/src/log-sync.ts:377-432`) berjalan dengan baik.
