# Desain Fitur Bantuan & Pengaduan Pelanggan (`/app/support`)

- **Tanggal**: 2026-10-30
- **Unit ID**: `TASK-20261030-CUSTOMER-SUPPORT`
- **Status**: Disetujui pada tahap Grilling (Q1–Q9)

## 1. Tujuan & Latar Belakang (Intent & The Why)
Pelanggan SatuLabs yang telah memiliki akun membutuhkan saluran langsung di dalam aplikasi untuk mengirimkan keluhan, kendala pembayaran (seperti nomor invoice yang sudah dibayar tetapi saldo belum masuk), kendala proses render AI yang memotong saldo tidak sesuai (menyertakan ID job), maupun kendala akun lainnya.

Pengiriman pesan dirancang **tanpa input alamat email manual** agar bebas dari kesalahan ketik maupun celah penyamaran identitas (IDOR/Spoofing): sistem otomatis mengambil alamat email pelanggan dari sesi terautentikasi (`session.userId`) dan meneruskan pesan ke `support@satulabs.id` dengan `Reply-To` otomatis mengarah ke email pelanggan, sehingga diskusi lanjutan berjalan murni melalui email.

## 2. Goals, Non-Goals, & Anti-Goals

### Goals
- Menyediakan halaman `/app/support` khusus pelanggan terautentikasi dengan pintu masuk pada menu profil/akun bawah di sidebar (`AppWorkspace`), tepat di bawah menu **Bahasa**.
- Menyediakan `Select` kategori topik bantuan yang otomatis menentukan format **Subject** email ke `support@satulabs.id` dan menyesuaikan teks petunjuk (*placeholder*) pada kolom pesan.
- Mengambil identitas pengirim (`userId`, `email`, `displayName`) mutlak dari sesi server (`session.userId`).
- Mengirim email bantuan ke `support@satulabs.id` dengan header `From: "<email_pelanggan> via SatuLabs" <noreply@satulabs.id>` dan `Reply-To: <email_pelanggan>` agar 100% lolos validasi SPF, DKIM, dan DMARC.
- Mencatat jejak aktivitas di `UserActivityLog` (`action: "SUPPORT_REQUEST_SENT"`).
- Menerapkan pembatasan laju (*rate-limit*) terpusat maksimal **5 pesan bantuan per 30 menit** per pengguna.
- Mendukung penuh dwibahasa (`id` & `en`).

### Non-Goals
- Tidak menampilkan dropdown daftar referensi Invoice atau Job dari database di dalam form. Pelanggan mengetikkan manual detail keluhan (seperti nomor invoice atau ID job) di kotak teks sesuai petunjuk *placeholder*.
- Tidak membangun sistem tiket/chat dua arah di dalam database atau halaman inbox baru di panel `/admin`. Tindak lanjut dan balasan dilakukan sepenuhnya melalui email (`support@satulabs.id` $\leftrightarrow$ email pelanggan).
- Tidak menyediakan fitur unggah lampiran gambar baru pada form bantuan.

### Anti-Goals
- **Dilarang** menerima atau mempercayai field `email` atau `userId` dari request body/query klien (wajib bebas IDOR sesuai ADR 0014).
- **Dilarang** mengirim payload menggunakan query string (wajib JSON body sesuai ADR 0016).
- **Dilarang** menggunakan inline style `style={{ ... }}` pada komponen halaman baru di `apps/web` (wajib Mantine / CSS module sesuai ADR 0011).
- **Dilarang** memalsukan header `From: <email_pelanggan>` secara mentah tanpa domain `@satulabs.id` karena akan merusak reputasi DMARC/DKIM server SMTP.

## 3. Keputusan Desain yang Dikunci (Q1–Q9)

### 3.1. Rute & Navigasi UI (Q1 & Q8)
- **Rute Halaman**: `/app/support` (`apps/web/app/app/support/page.tsx` me-render `SupportPageView` dari `apps/web/views/app/support/`).
- **Titik Akses Sidebar**: Di dalam `Menu.Dropdown` komponen `apps/web/components/app-workspace.tsx`, ditempatkan tepat di bawah item menu **Bahasa** dan di atas `Menu.Divider` tombol **Keluar**.
- **Fokus Halaman**: Hanya berfokus pada form input pengaduan/bantuan pelanggan (`Select` kategori + `Textarea` pesan 10–2.000 karakter + tombol kirim) serta konfirmasi pengiriman bahwa tindak lanjut akan dilakukan via email.

### 3.2. Kategori Topik, Subjek Email, & Placeholder Dinamis (Q2, Q3, & Q7)
Terdapat 5 nilai kategori (`category`) yang valid:

| Kode Kategori | Label (ID / EN) | Format Subjek Email ke `support@satulabs.id` | Placeholder Teks (ID) |
|---|---|---|---|
| `invoice` | Pembayaran & Invoice / Payment & Invoice | `[Bantuan: Pembayaran & Invoice] - <email>` | *"Tuliskan detail kendala pembayaran Anda dan sertakan Nomor Invoice (contoh: Invoice INV-594DDBBF sudah dibayar namun Sparks belum masuk)..."* |
| `billing` | Tagihan & Saldo Sparks / Billing & Sparks Balance | `[Bantuan: Tagihan & Billing] - <email>` | *"Tuliskan detail kendala saldo atau mutasi Sparks Anda..."* |
| `generate` | Render AI & Pemotongan Saldo / AI Render & Balance Deduction | `[Bantuan: Render & Pemotongan Saldo] - <email>` | *"Tuliskan kendala proses generate dan sertakan ID Job / Render jika ada (contoh: Job ID cmt... memotong saldo tidak sesuai)..."* |
| `account` | Akun & Keamanan / Account & Security | `[Bantuan: Akun & Keamanan] - <email>` | *"Tuliskan kendala terkait akses akun, profil, atau keamanan Anda..."* |
| `other` | Pertanyaan & Masukan Lainnya / Other Inquiries | `[Bantuan: Lainnya] - <email>` | *"Tuliskan pertanyaan atau kendala yang Anda alami di platform SatuLabs..."* |

### 3.3. Arsitektur Pengiriman Email & Keamanan (Q4, Q5, Q6, & Q9)
- **Endpoint Frontend BFF**: `POST /api/support` (`apps/web/app/api/support/route.ts`) terdaftar di `apps/web/lib/api-mapping.ts` memetakan ke `POST /customer/support`.
- **Endpoint Backend Fastify**: `POST /customer/support` membutuhkan autentikasi sesi pelanggan aktif (`requireUserSession`).
- **Validasi Payload**:
  - `category`: salah satu dari `["invoice", "billing", "generate", "account", "other"]`.
  - `message`: string setelah `trim()` minimal 10 karakter dan maksimal 2.000 karakter.
- **Rate Limit**: Terpusat di `packages/core/src/config/rate-limit.config.ts` (`CUSTOMER_SUPPORT_REQUEST`: `maxAttempts: 5`, `windowSeconds: 1800`).
- **Port Email (`EmailPort.sendSupportRequest`)**:
  - `To`: `process.env.SUPPORT_EMAIL ?? "support@satulabs.id"`
  - `From`: `"${userEmail} via SatuLabs" <noreply@satulabs.id>` (menggunakan alamat email dari `SMTP_FROM`)
  - `Reply-To`: `userEmail`
  - Menyertakan tanda tangan DKIM (jika terkonfigurasi), `Message-ID` unik `<support-... @satulabs.id>`, versi plain-text dan HTML terstruktur yang memuat metadata pelanggan (`User ID`, `Email`, `Nama`, `Kategori`, `Waktu Kirim UTC`) serta isi pesan keluhan yang telah di-escape dari injeksi HTML.
- **Observabilitas**: Mencatat entri `UserActivityLog` dengan `action: "SUPPORT_REQUEST_SENT"` dan metadata kategori.
