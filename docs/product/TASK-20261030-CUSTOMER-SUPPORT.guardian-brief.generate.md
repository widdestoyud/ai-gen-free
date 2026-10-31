---
doc_type: guardian-brief
template_name: guardian-brief
unit_id: TASK-20261030-CUSTOMER-SUPPORT
feature: generate
guardian: guardian-generate
status: Pre-Flight Brief
date: 2026-10-30
source_commit: eae82a680dc2fcff1df76836e1b11269878a8766
---

# Guardian Brief: TASK-20261030-CUSTOMER-SUPPORT — Fitur Studio AI, Eksekusi Job & Media Library (Generate)

Tanggal: 2026-10-30 · Guardian: `guardian-generate` · Status: Pre-Flight Brief

## Unit
- **Unit ID**: `TASK-20261030-CUSTOMER-SUPPORT`
- **Judul Permohonan**: Halaman & Kanal Bantuan/Pengaduan Pelanggan (`/app/support` & `POST /customer/support`)
- **Tipe Perubahan**: `fitur_baru`
- **Deskripsi Ringkas**: Menambahkan halaman pusat bantuan pelanggan di `/app/support` (`apps/web/app/app/support/page.tsx` → `apps/web/views/app/support/`) dengan entrypoint pada menu akun bawah sidebar (`apps/web/components/app-workspace.tsx` tepat di bawah menu Bahasa). Menyediakan formulir bantuan berfokus pada input kategori topik (`invoice`, `billing`, `generate`, `account`, `other`) dan pesan teks manual (mendukung lokalisasi `id` & `en`, tanpa daftar dropdown referensi otomatis dari DB dan tanpa riwayat chat dua arah). Pada kategori `generate` (`[Bantuan: Render & Pemotongan Saldo] - <email_pelanggan>`), pelanggan dapat mengetikkan ID Job secara manual di dalam pesan. Pengiriman dilakukan via `POST /api/support` → `POST /customer/support` melalui `EmailPort` (`apps/api/src/mail/smtp.ts`) ke `support@satulabs.id` dengan identitas pengirim diambil mutlak dari sesi server (`session.userId`), dicatat ke `UserActivityLog` (`SUPPORT_REQUEST_SENT`), dan dilindungi rate limit 5x per 30 menit per user.

## Journey Terdampak
- **Journey Utama**:
  1. **Navigasi Area Aplikasi Terautentikasi (`AppWorkspace`) & Studio Generate (`/app/generate` / `/app/library`)**: Penambahan item menu navigasi bantuan pada dropdown kartu akun bawah sidebar (`apps/web/components/app-workspace.tsx:190-298`) yang membungkus halaman `/app/generate` dan `/app/library`.
  2. **Journey 4 (Kegagalan Pengerjaan Inferensi / Kendala Render & Pemotongan Saldo)**: Pengguna yang mengalami kendala inferensi atau pertanyaan terkait pemotongan saldo job memilih kategori `generate` di `/app/support` dan menuliskan ID Job secara manual pada pesan pengaduan tanpa memicu query tambahan ke tabel `Job` atau mengganggu antrean worker.
- **Langkah Spesifik**:
  - Penambahan item `Menu.Item` menuju `/app/support` di `apps/web/components/app-workspace.tsx` tepat di bawah opsi Bahasa (`apps/web/components/app-workspace.tsx:216-282`) dan sebelum `Menu.Divider` tombol Keluar (`apps/web/components/app-workspace.tsx:283`).
  - Penyediaan opsi kategori `generate` dengan placeholder dinamis yang memandu pelanggan menyertakan ID Job secara manual tanpa meng-expose nama model/provider upstream.
  - Pengiriman email sinkron/langsung via `EmailPort` pada endpoint `POST /customer/support` tanpa menyentuh antrean BullMQ `generate`.
- **Dampak Pengalaman Pengguna**:
  - Pelanggan memiliki jalur pengaduan resmi terkait kendala render & pemotongan saldo langsung dari menu akun workspace.
  - Navigasi antar `/app/generate`, `/app/library`, dan `/app/support` berlangsung mulus di dalam shell `AppWorkspace` tanpa memutus state React Query (`generatedJobs`, `library`, `wallet`) maupun koneksi SSE global (`apps/web/components/app-workspace.tsx:67-101`).

## Halaman & Endpoint Disentuh (owner/konsumen)
| Tipe | Path / Route | Peran Fitur Ini (Owner / Konsumen) | Detail Modifikasi / Panggilan |
|---|---|---|---|
| Komponen Shell | `apps/web/components/app-workspace.tsx` | Konsumen (`generate`, `billing`, `auth`, `order`) | Menambahkan item menu `Support / Bantuan` (`href="/app/support"`) pada `Menu.Dropdown` akun pengguna tepat di bawah item menu Bahasa (`apps/web/components/app-workspace.tsx:216-282`), serta kamus i18n `nav` (`id` & `en`). |
| Halaman | `/app/support` (`apps/web/app/app/support/page.tsx`) | Konsumen (terkait topik `generate`) | Entrypoint halaman bantuan pelanggan terautentikasi yang merender view `apps/web/views/app/support/`. Menyediakan kategori `generate` (`[Bantuan: Render & Pemotongan Saldo] - <email_pelanggan>`) dengan placeholder dinamis untuk mengetik ID Job secara manual. |
| Endpoint | `POST /api/support` → `POST /customer/support` | Konsumen (terkait topik `generate`) | Terdaftar di `apps/web/lib/api-mapping.ts`. Menerima JSON body `{ category, message }`, mengambil `userId`, `email`, `displayName` dari `session.userId` (ADR 0014), mengirim email via `EmailPort`, dan mencatat `SUPPORT_REQUEST_SENT` di `UserActivityLog` tanpa membaca/memutasi tabel `Job` atau antrean BullMQ. |
| Halaman (Isolasi) | `/app/generate` & `/app/library` | Owner (`guardian-generate`) | **Tidak dimodifikasi**. Wajib dipastikan bebas regresi saat pengguna berpindah ke/dari `/app/support` melalui sidebar `AppWorkspace`. |
| Endpoint (Isolasi) | `POST /jobs`, `GET /customer/models`, `GET /customer/library`, `GET /customer/generated/:id/events` | Owner (`guardian-generate`) | **Tidak dimodifikasi**. Tidak boleh ada pemanggilan otomatis daftar job atau model ke backend pada saat membuka `/app/support`. |

## Invariant Wajib Dijaga
- [ ] **Kerahasiaan mutlak nama model & provider upstream (`AGENTS.md:104`)**: Teks UI, placeholder dinamis kategori `generate`, opsi bantuan, maupun respons API `/customer/support` **DILARANG KERAS** menyebut nama model atau vendor upstream (seperti Siray, Fal.ai, OpenAI, Flux, Seedance, Seedream, Wan, Qwen, ByteDance, Alibaba). Gunakan istilah generik atau identifier abstrak kanonik (`t2i-standard`, `video-standard`, dsb.) jika diperlukan contoh di placeholder.
- [ ] **Isolasi penuh dari antrean BullMQ `generate` dan siklus kredit Job (`Capabilities-And-Boundaries.md:57-58`, ADR 0008)**: Pengiriman tiket bantuan via `POST /customer/support` hanya memanggil `EmailPort` (`apps/api/src/mail/smtp.ts`) dan mencatat `UserActivityLog`. Dilarang keras memasukkan job pengiriman email ke antrean BullMQ `generate` (`apps/worker/src/index.ts`), dilarang mengubah status `Job`, dilarang memicu `holdForJob`/`captureJob`/`releaseJob`, serta dilarang menyentuh `user.nextGenerateAt` (cooldown).
- [ ] **Zero Auto-Fetch Daftar Job/DB pada Halaman `/app/support` (Keputusan Grilling #2 & #4)**: Halaman `/app/support` tidak boleh memanggil `GET /api/jobs` (`/customer/generated-lists`) atau `GET /api/library` untuk mengisi dropdown referensi ID Job. Pelanggan mengetikkan ID Job secara manual pada pesan teks saat memilih kategori `generate`.
- [ ] **Kepatuhan Arsitektur Web, Mantine UI tanpa Inline Style, & Kamus API Mapping (ADR 0011, ADR 0013, ADR 0016, ADR 0017)**:
  - Route `/app/support` di `apps/web/app/app/support/page.tsx` hanya berisi entry point routing; logika presentasi diisolasi di `apps/web/views/app/support/` dan controller di `apps/web/hooks/`.
  - Dilarang menambahkan `style={{ ... }}` baru pada `apps/web/views/app/support/**` maupun saat menambahkan `Menu.Item` di `apps/web/components/app-workspace.tsx` (gunakan props komponen Mantine dan class CSS module `classes.menuItem`).
  - Payload `{ category, message }` wajib dikirim sebagai JSON body pada `POST /api/support` (ADR 0016) dan wajib didaftarkan secara eksplisit di `apps/web/lib/api-mapping.ts` (ADR 0017).
- [ ] **Keutuhan Navigasi & Tracking Asinkron Studio (`.gemini/steering/ASYNC_JOB_TRACKING.md`, `apps/web/components/app-workspace.tsx:61-101`)**: Penambahan menu `/app/support` di `app-workspace.tsx` wajib memanggil `close()` pada mobile drawer saat diklik, tidak merusak listener SSE `/api/invoices/events`, dan tidak mengganggu alur tracking `useGenerateStudio` (`/app/generate?jobId=...`) maupun batas 1 job aktif (HTTP 409 `JOB_IN_PROGRESS`).

## Known Pitfalls
- **Potensi Kesalahan 1: Kebocoran Nama Vendor/Model Upstream pada Placeholder Kategori `generate`**
  - *Deskripsi*: Saat membuat teks placeholder dinamis untuk kategori `generate` (`[Bantuan: Render & Pemotongan Saldo]`), developer tidak sengaja menulis contoh seperti *"Contoh: Gagal render model Flux / Seedance pada Job ID..."*.
  - *Cara Menghindari*: Patuhi `AGENTS.md:104`. Gunakan kalimat netral pada kamus i18n (`id` & `en`), misalnya: *"Jelaskan kendala render atau pemotongan Spark Anda. Sertakan ID Job (contoh: clx...) serta waktu kejadian agar tim kami dapat memeriksa lebih cepat."*
- **Potensi Kesalahan 2: Penggunaan Inline Style `style={{ ... }}` pada `app-workspace.tsx` atau View `/app/support`**
  - *Deskripsi*: Developer menyalin gaya inline saat menambahkan `Menu.Item` bantuan di `apps/web/components/app-workspace.tsx` atau menaruh `style={{ ... }}` pada komponen form Mantine di `apps/web/views/app/support/`.
  - *Cara Menghindari*: Gunakan class `classes.menuItem` yang sudah tersedia di `apps/web/components/app-workspace.module.css` (seperti item Profil dan Pesanan pada `apps/web/components/app-workspace.tsx:192-213`) dan gunakan CSS Modules + Mantine style props pada `apps/web/views/app/support/`.
- **Potensi Kesalahan 3: Lupa Menutup Mobile Navbar (`close()`) atau Merusak State Dropdown Bahasa di `app-workspace.tsx`**
  - *Deskripsi*: Klik pada item menu Bantuan di layar mobile tidak menutup drawer navigasi `AppShell.Navbar`, atau penempatan `Menu.Item` Bantuan terjebak di dalam blok kondisional `{langExpanded ? (...) : null}` (`apps/web/components/app-workspace.tsx:246-281`).
  - *Cara Menghindari*: Tempatkan `Menu.Item` Bantuan tepat **setelah** blok `{langExpanded ? (...) : null}` selesai (baris 281) dan **sebelum** `<Menu.Divider />` (baris 283), sehingga saat akordeon Bahasa dibuka (`langExpanded = true`), opsi Indonesia/English tetap tampil tepat di bawah item Bahasa dan diikuti oleh item Bantuan, lalu sertakan `onClick={() => close()}`.

## Skenario Wajib Diuji QA
1. **Skenario Positif (Happy Path — Pengiriman Bantuan Kategori `generate` & Navigasi Sidebar)**:
   - *Langkah*: Login sebagai pelanggan, buka sidebar bawah di `/app/generate`, klik menu akun → pastikan item **Bantuan / Support** tampil tepat di bawah menu **Bahasa / Language** (baik saat sub-menu bahasa tertutup maupun terbuka). Klik item tersebut untuk menuju `/app/support`, pilih kategori `generate` (*Render & Pemotongan Saldo*), amati perubahan placeholder dinamis (dalam Bahasa Indonesia & Inggris), ketik pesan bantuan yang memuat ID Job manual, lalu kirim.
   - *Ekspektasi*: Permintaan `POST /api/support` → `POST /customer/support` berhasil (HTTP 200/201), email terkirim via `EmailPort` ke `support@satulabs.id` dengan subjek `[Bantuan: Render & Pemotongan Saldo] - <email_pelanggan>`, header `From: "<email_pelanggan> via SatuLabs" <noreply@satulabs.id>`, `Reply-To: <email_pelanggan>`, aktivitas `SUPPORT_REQUEST_SENT` tercatat di `UserActivityLog`, dan tidak ada nama model/provider upstream di seluruh DOM maupun jaringan.
2. **Skenario Negatif (Rate Limit, Validasi Input, & Anti-IDOR)**:
   - *Langkah*:
     a) Kirim request `POST /api/support` sebanyak 6 kali berturut-turut dalam 30 menit oleh akun yang sama.
     b) Kirim payload dengan `category` tidak valid, pesan kosong, atau menyisipkan field `email`/`userId` milik pengguna lain di JSON body maupun query string (`?category=generate&message=test`).
   - *Ekspektasi*:
     a) Request ke-1 s.d. ke-5 berhasil; request ke-6 ditolak dengan HTTP 429 sesuai konfigurasi di `rate-limit.config.ts`.
     b) Payload tidak valid ditolak HTTP 400 (`E002`); field `email`/`userId` dari body diabaikan sepenuhnya karena identitas diambil mutlak dari `session.userId` (ADR 0014); pengiriman via query string ditolak (ADR 0016).
3. **Skenario Regresi Journey Terkait (Inferensi Studio AI, Batas 1 Job Aktif 409, Tanpa Cooldown Gagal, & Navigasi `?jobId=`)**:
   - *Langkah*:
     a) Submit 1 job inferensi di `/app/generate` (status `queued`/`running`), coba submit job kedua dari tab kedua → pastikan tetap ditolak HTTP 409 (`B001` `JOB_IN_PROGRESS`).
     b) Saat job sedang `running`, navigasi ke `/app/support` lewat menu sidebar untuk mengirim pesan kategori `generate`, lalu kembali ke `/app/generate` (atau melalui redirect `/app/generate?jobId=<id>` dari `/app/library`).
     c) Simulasikan 1 job inferensi gagal (`failed`) → pastikan poin yang di-hold dilepas (`releaseJob`) dan akun tidak terkena cooldown (`nextGenerateAt` tidak bertambah).
   - *Ekspektasi*: Penambahan fitur `/app/support` dan perubahan pada `app-workspace.tsx` sama sekali tidak mengganggu antrean worker `generate`, koneksi SSE progres job, sinkronisasi cache URL `?jobId=`, aturan tanpa cooldown saat job gagal, maupun isolasi katalog model abstrak.
