---
feature: home
guardian: guardian-home
doc_type: boundaries
source_commit: 5c6e501
updated: 2026-11-01
tags: [guardian/home, doc/boundaries]
---

# Kapabilitas & Batasan: Home & Telemetry

Dokumen ini mendefinisikan batasan wewenang (*capabilities & boundaries*), invariant arsitektur wajib, keputusan ADR, serta penanganan kode error untuk domain Home & Telemetry.

---

## Bisa Dilakukan

Hal-hal yang secara sah menjadi kapabilitas domain Home & Telemetry:

1. **Penyajian Etalase Publik & Showcase Interaktif**:
   - Menampilkan beranda `/` (`apps/web/app/page.tsx:1-124`) dan `/landing-page` (`apps/web/app/landing-page/page.tsx:1-123`) yang memuat Hero section sinematik, galeri inspirasi model kanonik (`apps/web/views/landing/components/landing-models.tsx:1-271`), rincian fitur bento grid, jaminan privasi, 3 langkah alur, dan FAQ.
   - Menyajikan modal inspeksi detail `ShowcaseInspectorModal` (`apps/web/views/landing/components/showcase-inspector-modal.tsx:1-198`) dengan pratinjau media AVIF ≤ 22 KB + placeholder BlurHash, video WebM on-demand ≤ 120 KB, salin prompt gratis, badge rasio aspek kanonik, dan estimasi Sparks.
   - Menyajikan rute kebijakan privasi `/privacy` (`apps/web/app/privacy/page.tsx:1-11`) dan syarat ketentuan `/terms` (`apps/web/app/terms/page.tsx:1-11`) yang memuat data klausul hukum dinamis.
2. **Pengelolaan CMS Showcase & Legal Dokumen**:
   - Menyediakan panel admin kurasi karya galeri di `/admin/showcase` (`apps/web/app/admin/showcase/page.tsx:1-12`) dengan CRUD penuh, filter tipe media, toggle aktif, dan pengurutan `sortOrder` (`apps/api/src/routes/showcase.ts:30-246`).
   - Menyediakan panel admin klausul legal di `/admin/legal` (`apps/web/app/admin/legal/page.tsx:1-12`) untuk pembaruan teks `terms`, `privacy`, dan modal `upload-policy` (`apps/api/src/routes/legal.ts:30-164`).
   - Memicu penjadwalan siaran email notifikasi pembaruan hukum otomatis via worker BullMQ mandiri `legal-notify` (`apps/worker/src/legal-notify.ts:12-132`) yang menggunakan transporter `legal-mailer` (`apps/worker/src/legal-mailer.ts:42-142`) dengan penandatanganan DKIM dan kepatuhan pengirim massal.
3. **Funnel Handoff Coba di Studio (`satulabs:pending_remix`)**:
   - Menyediakan jembatan konversi saat pengunjung menekan "Coba Prompt Ini di Studio" pada modal showcase (`apps/web/hooks/use-landing-page.ts:93-118`). Payload disimpan ke `sessionStorage` dengan kunci `satulabs:pending_remix` (TTL 30 menit) dan diteruskan ke `/app/generate` tanpa pernah melakukan auto-submit atau memotong saldo.
4. **Pengelolaan Metadata SEO & Pelacakan**:
   - Menetapkan metadata title template, openGraph, robots indexing policy, author, dan keywords pada `apps/web/app/layout.tsx:13-60`.
   - Menginjeksi tag manager pihak ketiga (Google Tag Manager & GA) secara deklaratif melalui komponen script di `apps/web/app/layout.tsx:50-60`.
5. **Orkestrasi CTA & Modal Autentikasi**:
   - Mengontrol transisi antar modal masuk, registrasi, lupa password, dan OTP secara deklaratif tanpa mengubah path URL (`apps/web/hooks/use-landing-page.ts:46-85`). Modal dimuat secara lazy-loading via `next/dynamic` dengan `ssr: false` (`apps/web/views/landing/landing-view.tsx:18-35`).
   - Membersihkan query parameter error OAuth pasca-redirect eksternal (`apps/web/hooks/use-landing-page.ts:24-35`).
6. **Navigasi Harga & Handoff Pesanan**:
   - Menampilkan paket harga koin yang dimuat secara SSR dari backend (`apps/web/views/landing/components/landing-pricing.tsx:15-74`).
   - Melakukan handoff pengunjung ke checkout pesanan `/checkout?packageId=...` yang dimiliki oleh `guardian-order` (`apps/web/views/landing/landing-view.tsx:70-72`).
7. **Observabilitas & Audit Aktivitas**:
   - Menyediakan panel admin audit log jejak perubahan di `/admin/audit` (`apps/web/app/admin/audit/page.tsx:61-83`).
   - Mencatat setiap interaksi sistem oleh pengguna ke dalam `UserActivityLog` secara asinkron tanpa memblokir request transaksi (`apps/api/src/activity/service.ts:16-49`), termasuk aksi pengiriman bantuan pelanggan `SUPPORT_REQUEST_SENT` dari `/app/support` (`apps/api/src/auth/service.ts:1984-1992`). Tabel aktivitas pengguna admin (`UserActivityTable` di `apps/web/views/admin/users/components/user-activity-table.tsx:30-34`) mengenali aksi ini dengan label "Kirim Tiket Bantuan" (`apps/web/lib/admin.ts:95-96`) dan badge warna "cyan".
   - Mengoperasikan microservice observabilitas telemetry terpisah di port 5050 untuk memantau metrik Redis, antrean BullMQ, dan histori log sistem (`apps/telemetry/src/index.ts:17-327`).

---

## Tidak Boleh Dilakukan

Batasan ketat (*hard boundaries*) yang dilarang dilanggar oleh domain Home:

1. **Dilarang Mengekspos Nama Provider / Model Upstream di Publik**:
   - Komponen landing page, showcase model, teks promo, dan respons API publik dilarang keras memuat nama vendor upstream seperti OpenAI, Bytedance, Alibaba, Flux, GPT, Seedance, Wan, Qwen, Fal.ai, atau Siray (`AGENTS.md:52-57`).
   - Seluruh nama model wajib diabstraksikan menjadi identitas kanonik (`t2i-standard`, `t2i-spicy`, `video-standard`, `video-spicy`) menggunakan utilitas anti-vendor leak (`apps/api/src/showcase/anti-vendor.ts:20-42`).
2. **Dilarang Mengunduh Otomatis File Video MP4 Berat Saat Initial Load**:
   - Berkas `.mp4` video berat (misalnya `hero-main.mp4` 1.7MB atau `video-sd25-*.mp4` 1.8MB) dilarang keras diunduh otomatis pada initial render beranda demi mempertahankan anggaran transfer jaringan sub-500KB (`apps/web/views/landing/components/landing-hero.tsx:1-100`).
3. **Dilarang Membuat Kontrol Interaktif Bersarang (WCAG 4.1.2 Zero Nested Controls)**:
   - Elemen pembungkus kartu inspirasi dilarang menggunakan atribut `role="button"` jika membungkus elemen interaktif lain seperti `<button>` atau tautan `<a>`, untuk mencegah error aksesibilitas pembaca layar (`apps/web/views/landing/components/landing-hero.tsx:210-254`, `apps/web/views/landing/components/landing-models.tsx:50-130`).
4. **Dilarang Menghilangkan atau Mengubah Kunci Salinan Teks Eksisting (Preserved Copy)**:
   - Seluruh 100% kunci kamus teks eksisting (`apps/web/messages/id.json:627-755`) wajib dipreservasi tanpa ada teks yang hilang, terpotong, atau terdistorsi selama proses pembaruan desain beranda.
5. **Dilarang Menangani Logika Kredensial & Autentikasi Langsung**:
   - Domain Home tidak boleh memproses verifikasi password, pembuatan session, atau enkripsi token sendiri; tugas ini wajib diserahkan kepada `guardian-auth` (`apps/web/hooks/use-landing-page.ts:4-6`).
6. **Dilarang Memproses Checkout / Transaksi Keuangan**:
   - Domain Home tidak boleh membuat invoice, memproses pembayaran gateway, atau memotong kuota sparks; alur diarahkan ke `/checkout` milik `guardian-order` (`apps/web/views/landing/landing-view.tsx:70-72`).
7. **Dilarang Membiarkan Kegagalan Logging Menggagalkan Transaksi Bisnis**:
   - Fungsi `recordUserActivity` wajib berjalan non-blocking dan membungkus eksekusi dalam blok try-catch yang aman agar anomali pada tabel log tidak mematikan fitur login, pemesanan, atau generate (`apps/api/src/activity/service.ts:45-48`).
8. **Dilarang Melakukan Paginasi atau Penyaringan Client-Side**:
   - Halaman `/admin/audit`, `/admin/showcase`, dan rute aktivitas dilarang mengambil semua baris data lalu melakukan slicing array di memori browser; seluruh limit, offset, filter aksi, dan sorting wajib dijalankan di level database Postgres (`apps/web/app/admin/audit/page.tsx:20-58` dan `AGENTS.md:57`).
9. **Dilarang Mengirim State Aksi Autentikasi via Query String URL**:
   - Sesuai ADR 0016, parameter sensitif atau state aksi modal tidak boleh ditempelkan pada URL query string (`docs/adr/0016-json-body-payload-only.md:15-27`).
10. **Dilarang Mengirim Email Siaran Hukum HTML-Only Tanpa Kepatuhan Deliverabilitas**:
    - Modul pengiriman notifikasi legal (`legal-mailer.ts`) dilarang mengirim email bertipe HTML-only tanpa menyertakan alternatif teks polos (`text/plain`), dilarang menghilangkan header kepatuhan pengirim massal RFC 8058 (`List-Unsubscribe` & `List-Unsubscribe-Post: List-Unsubscribe=One-Click`), serta dilarang menggunakan Message-ID relay lokal default (`apps/worker/src/legal-mailer.ts:61-66, 127-140`).

---

## Invariant & ADR

Keputusan arsitektur dan invariant yang wajib dipertahankan:

1. **ADR 0013: Separation of Concerns (Hooks sebagai Controller)**:
   - File `apps/web/views/landing/` hanya boleh berupa Mantine View yang menerima props atau controller hooks (`apps/web/views/landing/landing-view.tsx:25-40`).
   - Logika state, scroll, modal, dan funnel remix wajib terisolasi di `apps/web/hooks/use-landing-page.ts:8-134` dan `apps/web/hooks/use-showcase.ts:1-221`.
2. **ADR 0018: Paginasi, Pengurutan, & Penyaringan Server-Side**:
   - Paginasi pada `apps/api/src/admin/service.ts:723-737` dan `apps/api/src/showcase/service.ts:29-155` memanfaatkan indexing PostgreSQL (`prisma/schema.prisma:475-478`).
   - Halaman `apps/web/app/admin/audit/page.tsx:20-58` dan `apps/web/views/admin/showcase/admin-showcase-view.tsx:1-210` meneruskan parameter limit, cursor/page, dan filter langsung ke API backend.
3. **ADR 0017: Struktur Direktori Web & Pemetaan Kontrak API**:
   - Entry point diisolasi ke `apps/web/app/` sedangkan tampilan ke `apps/web/views/` (`AGENTS.md:52-55`).
   - Seluruh endpoint Fastify backend yang dipanggil oleh Home terdaftar di `apps/web/lib/api-mapping.ts:25-85`.
4. **Strict Sub-500KB Performance Budget**:
   - Total initial First Load JS halaman beranda ditekan sub-500KB (aktual 227 kB) melalui lazy-load modal auth via `next/dynamic` dengan `ssr: false` (`apps/web/views/landing/landing-view.tsx:18-35`).
   - Seluruh poster dan kartu galeri dikonversi ke AVIF ≤ 22 KB (maksimum 22.3 KB) dengan placeholder BlurHash ~28 karakter (CLS 0.00). Pratinjau video WebM dibatasi ≤ 120 KB dan hanya di-stream on-demand saat pointer hover atau di modal inspeksi.
5. **Isolasi Worker Antrean BullMQ (`legal-notify`) & Standar Deliverabilitas Email Legal**:
   - Pekerjaan pengiriman notifikasi broadcast pembaruan klausul hukum berjalan pada queue independen `legal-notify` (`apps/worker/src/legal-notify.ts:12-132`).
   - Queue inferensi utama `generate` dan pengiriman email OTP transaksional terisolasi penuh sehingga kapasitas SMTP tidak terganggu saat broadcast massal dipicu.
   - Setiap pesan notifikasi hukum wajib dikirim dengan format MIME `multipart/alternative` (`text` dan `html`), menyematkan header RFC 8058 One-Click Unsubscribe (`List-Unsubscribe: <https://satulabs.id/terms>`, `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, `Precedence: bulk`), serta header RFC 5322 (`replyTo: support@satulabs.id`, `messageId: <legal-${slug}-${Date.now()}-${uuid}@satulabs.id>`) (`apps/worker/src/legal-mailer.ts:61-66, 127-140`).
   - Penandatanganan kriptografis DKIM dilakukan otomatis via `resolveDkimConfig` dengan fallback graceful tanpa error pada lingkungan lokal (`apps/worker/src/legal-mailer.ts:17-30, 45-52`).
6. **Non-Blocking Observabilitas & Resilience**:
   - Logger aktivitas pengguna dirancang fire-and-forget dengan penanganan error internal (`apps/api/src/activity/service.ts:45-48`).
   - Telemetry watcher menggunakan mekanisme debounced sync untuk mencegah starvation I/O pada server log (`apps/telemetry/src/log-sync.ts:363-375`).
7. **Penyelarasan Standar Deliverabilitas Email Lintas Modul (Zero Spam Traps & Hostinger SMTPS Port 465)**:
   - Transmisi email transaksional sistem yang dipicu dari interaksi beranda terikat pada standar anti-spam: eliminasi manipulasi font mini dan kontras rendah pada layout preheader (`apps/api/src/mail/smtp.ts:96-98`), sanitasi Display Name bebas karakter `@` via `formatSupportSenderDisplayName` (`apps/api/src/mail/smtp.ts:57-77`), dan koneksi Hostinger SMTP Port 465 SSL/TLS dengan batas timeout deterministik (`apps/api/src/mail/smtp.ts:34-39, 168-177`). Hal ini menjamin email OTP modal auth beranda mendarat langsung di Primary Inbox.

---

## Kode Error

Kode error terstandarisasi yang diproduksi atau ditangani oleh domain Home & Telemetry:

| Kode Error | HTTP Status | Nama Error | Kondisi Pemicu & Penanganan | Bukti File:Baris |
|---|---|---|---|---|
| `D001` | 400 | `ADMIN_INVALID_PARAM` | Terjadi saat parameter query audit log (`page`, `limit`, `sortBy`, `sortOrder`) tidak sesuai tipe data | `packages/core/src/errors.ts:45` |
| `E001` | 503 | `NOT_READY` | Layanan backend belum siap melayani traffic atau koneksi database terputus | `packages/core/src/errors.ts:48` |
| `E002` | 400 | `VALIDATION_ERROR` | Terjadi ketika payload endpoint ingest log (`/api/ingest`) tidak menyertakan field wajib `message` atau `event` | `packages/core/src/errors.ts:49` |
| `E003` | 404 | `NOT_FOUND` | Terjadi saat pemanggilan log sistem spesifik via `GET /api/logs/:id` tidak menemukan id yang dicari | `packages/core/src/errors.ts:50` |
| `E004` | 429 | `SYSTEM_RATE_LIMITED` | Batas kecepatan request sistem terlampaui pada endpoint observabilitas | `packages/core/src/errors.ts:51` |
