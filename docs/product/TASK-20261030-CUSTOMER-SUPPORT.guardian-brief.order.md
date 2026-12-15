---
doc_type: guardian-brief
unit_id: TASK-20261030-CUSTOMER-SUPPORT
feature: order
guardian: guardian-order
updated: 2026-10-30
---

# Guardian Brief: TASK-20261030-CUSTOMER-SUPPORT — Fitur Katalog Paket & Pembayaran (Order)

Tanggal: 2026-10-30 · Guardian: `guardian-order` · Status: Pre-Flight Brief

## Unit
- **Unit ID**: `TASK-20261030-CUSTOMER-SUPPORT`
- **Judul Permohonan**: Halaman & Endpoint Pengaduan/Bantuan Pelanggan (`/app/support` & `POST /customer/support`)
- **Tipe Perubahan**: `fitur_baru`
- **Deskripsi Ringkas**: Penambahan halaman bantuan/pengaduan pelanggan di `/app/support` (diakses melalui menu akun bawah sidebar di bawah menu Bahasa pada `apps/web/components/app-workspace.tsx`) yang mengirim email pengaduan satu arah ke `support@satulabs.id` melalui `EmailPort` (`apps/api/src/mail/smtp.ts`) dengan 5 kategori topik (`invoice`, `billing`, `generate`, `account`, `other`), identitas pengirim otomatis dari sesi server (`session.userId` bebas IDOR), tanpa daftar referensi otomatis dari database, tanpa riwayat percakapan di web, zero schema change di Prisma, pencatatan di `UserActivityLog` (`SUPPORT_REQUEST_SENT`), dan rate-limit 5x per 30 menit per user.

## Journey Terdampak
- **Journey Utama**: Tidak memodifikasi langsung Journey 1–5 pada `docs/knowledge/03-order/Journey-Flow.md` (Pembelian Paket Koin Online, Pembayaran Transfer Manual, Transaksi Gagal/Expired, Unauthenticated Checkout, dan Administrasi Katalog Paket tetap utuh 100%).
- **Langkah Spesifik**: Menyediakan jalur eskalasi bantuan manual satu arah pasca-transaksi ketika pelanggan memilih kategori `invoice` (`[Bantuan: Pembayaran & Invoice] - <email_pelanggan>`) dan mengetik manual nomor referensi tagihan (misal: `INV-594DDBBF` yang dihasilkan oleh `createInvoice` di `apps/api/src/wallet/service.ts:114`) di dalam teks pesan.
- **Dampak Pengalaman Pengguna**: Pelanggan yang mengalami kendala pembayaran atau membutuhkan bantuan terkait invoice memiliki saluran pengaduan resmi di `/app/support` tanpa mengganggu alur checkout di `/checkout`, manajemen pesanan di `/app/order`, maupun unggah bukti pembayaran manual (`POST /invoices/:id/proof`).

## Halaman & Endpoint Disentuh (owner/konsumen)
| Tipe | Path / Route | Peran Fitur Ini (Owner / Konsumen) | Detail Modifikasi / Panggilan |
|---|---|---|---|
| Halaman | `/app/support` (`apps/web/app/app/support/page.tsx` → `apps/web/views/app/support/`) | Konsumen kontekstual (kategori `invoice`) | Halaman baru untuk formulir bantuan pelanggan. Menyediakan opsi topik `invoice` dengan placeholder dinamis yang memandu pengetikan manual kode `INV-XXXXXXXX`. **Tidak** memanggil endpoint daftar invoice dan **tidak** menyentuh halaman `/app/order` (`apps/web/views/app/order/order-view.tsx:1-205`) atau `/checkout` (`apps/web/views/checkout/checkout-view.tsx:1-825`). |
| Komponen Shell | `apps/web/components/app-workspace.tsx:66-101, 137-310` | Konsumen bersama (Shell Workspace) | Penambahan item menu navigasi ke `/app/support` di menu akun bawah sidebar tepat di bawah menu Bahasa. Wajib menjaga utuh listener SSE global `/api/invoices/events` pada `apps/web/components/app-workspace.tsx:67-101` yang menginvalidasi `queryKeys.orderInvoices()`. |
| Endpoint | `POST /api/support` → `POST /customer/support` | Konsumen kontekstual (pelaporan kategori `invoice`) | Endpoint baru penerima JSON body `{ category, message }`. Ketika `category === "invoice"`, backend memformat subjek email menjadi `[Bantuan: Pembayaran & Invoice] - <email_pelanggan>` dan mengirimkannya via `EmailPort` tanpa membaca/mengubah tabel `Invoice` (`prisma/schema.prisma:253-295`). |

## Invariant Wajib Dijaga
- [x] **Isolasi Mutlak State & Finite State Machine Invoice (`Capabilities-And-Boundaries.md`)**: Pengiriman pengaduan dengan kategori `invoice` (`POST /customer/support`) bersifat **murni pelaporan via email** dan **DILARANG** membaca, mengunci, atau memodifikasi status record `Invoice` (`unpaid`, `awaiting_review`, `paid`, `rejected`, `expired`, `canceled`) di `prisma/schema.prisma:253-295`, serta dilarang menggantikan fungsi unggah bukti transfer manual `POST /invoices/:id/proof` (`apps/api/src/routes/wallet.ts:240-273`).
- [x] **Keutuhan Alur Payment Gateway, Webhook, & Idempotensi (ADR 0008)**: Penambahan endpoint support tidak boleh menyentuh atau mengubah inisiasi pembayaran `POST /invoices/:id/pay` (`apps/api/src/routes/payment.ts:111-172`), keempat endpoint webhook (`POST /webhooks/midtrans`, `/webhooks/dana`, `/webhooks/xendit`, `/webhooks/doku` pada `apps/api/src/routes/payment.ts:243-497`), verifikasi signature `timingSafeEqual`, maupun pessimistic lock `SELECT ... FOR UPDATE` pada `apps/api/src/wallet/payment.ts:288-353`.
- [x] **Isolasi Halaman `/app/order` & `/checkout` Tanpa Query Tambahan**: Sesuai keputusan produk yang dikunci (Q2), halaman `/app/support` tidak menampilkan dropdown/daftar referensi invoice otomatis dari database. Pelanggan mengetik sendiri nomor invoice (misal `INV-594DDBBF`) di dalam pesan. Halaman `/app/order` (`apps/web/views/app/order/order-view.tsx`) dan `/checkout` (`apps/web/views/checkout/checkout-view.tsx`) tidak mengalami perubahan struktural maupun regresi query cache (`orderPackages`, `catalogPackages`, `orderInvoices`).
- [x] **Keutuhan Global SSE Listener di `AppWorkspace`**: Saat menambahkan entrypoint `/app/support` di `apps/web/components/app-workspace.tsx`, listener SSE `/api/invoices/events` (`apps/web/components/app-workspace.tsx:67-101`) yang bertugas menyinkronkan status invoice dan saldo secara event-driven (tanpa polling interval) wajib tetap berjalan tanpa gangguan.
- [x] **Identitas Pengirim Mutlak dari Sesi Server & Payload JSON Body (ADR 0014 & ADR 0016)**: Endpoint `POST /customer/support` wajib mengambil `userId`, `email`, dan `displayName` mutlak dari sesi server terautentikasi (`requireUser`), menolak request tanpa sesi (HTTP 401), mengabaikan klaim identitas dari body/query klien (bebas IDOR), serta menerima `{ category, message }` murni dari JSON body (terdaftar di `apps/web/lib/api-mapping.ts`).

## Known Pitfalls
- **Potensi Kesalahan 1: Side-Effect Tidak Sengaja pada Tabel `Invoice` atau Validasi Keberadaan Nomor Invoice di DB**
  - *Deskripsi*: Developer mencoba mem-parsing string `INV-XXXXXXXX` dari `message` lalu melakukan query/update ke tabel `Invoice` (misal menahan auto-expire atau mengubah status ke `awaiting_review`).
  - *Cara Menghindari*: Jaga agar service support 100% bebas dari operasi tulis/baca ke tabel `Invoice`. Kategori `invoice` hanya menentukan subjek email `[Bantuan: Pembayaran & Invoice] - <email_pelanggan>` dan placeholder di UI.
- **Potensi Kesalahan 2: Regresi pada `AppWorkspace` yang Memutus Listener SSE `/api/invoices/events`**
  - *Deskripsi*: Modifikasi menu sidebar bawah di `apps/web/components/app-workspace.tsx` tanpa sengaja merusak `useEffect` koneksi `EventSource("/api/invoices/events")` atau menambahkan inline style `style={{ ... }}` yang melanggar ADR 0011.
  - *Cara Menghindari*: Hanya tambahkan item menu `/app/support` menggunakan komponen Mantine & CSS Module `app-workspace.module.css` tepat di bawah menu Bahasa, tanpa mengubah `useEffect` SSE maupun daftar `navItems` utama.
- **Potensi Kesalahan 3: Header Injection / Spoofing pada Nama Pengirim atau Reply-To Email**
  - *Deskripsi*: Menyisipkan `email` atau `displayName` ke header `From: "<email_pelanggan> via SatuLabs" <noreply@satulabs.id>` dan `Reply-To: <email_pelanggan>` tanpa sanitasi karakter baris baru (`\r`, `\n`) atau menggunakan input dari body klien.
  - *Cara Menghindari*: Ambil `email` mutlak dari record user sesi server di database dan sanitasi karakter kontrol sebelum diteruskan ke method pengiriman di `EmailPort` (`apps/api/src/mail/smtp.ts`).

## Skenario Wajib Diuji QA
1. **Skenario Positif (Happy Path — Pengaduan Kategori `invoice`)**:
   - *Langkah*: Login sebagai pelanggan aktif, buka menu akun bawah di sidebar (di bawah menu Bahasa) → klik menu menuju `/app/support`. Pilih kategori `invoice` (pastikan placeholder dinamis mencontohkan pengetikan nomor invoice seperti `INV-594DDBBF`), isi pesan keluhan beserta nomor invoice manual, lalu kirim.
   - *Ekspektasi*: Request `POST /api/support` → `POST /customer/support` mengembalikan HTTP 200/201, email terkirim ke `support@satulabs.id` dengan subjek `[Bantuan: Pembayaran & Invoice] - <email_pelanggan>`, header `From: "<email_pelanggan> via SatuLabs" <noreply@satulabs.id>`, `Reply-To: <email_pelanggan>`, dan aktivitas `SUPPORT_REQUEST_SENT` tercatat di `UserActivityLog`.
2. **Skenario Negatif (Edge Case / Rate Limit / Auth & IDOR Protection)**:
   - *Langkah*:
     1. Kirim `POST /customer/support` tanpa cookie sesi login, atau kirim payload berisi `{ category: "invoice", message: "...", email: "spoof@gmail.com", userId: "other-user" }`.
     2. Kirim request `POST /customer/support` sebanyak 6 kali berturut-turut dalam waktu kurang dari 30 menit oleh user yang sama.
     3. Kirim kategori di luar whitelist (`invoice`, `billing`, `generate`, `account`, `other`) atau pesan kosong.
   - *Ekspektasi*:
     1. Tanpa sesi ditolak dengan HTTP 401; jika login, field `email`/`userId` di body diabaikan dan tetap menggunakan email sesi server.
     2. Request ke-6 ditolak oleh rate limiter (batas maksimal 5x per 30 menit per user sesuai `rate-limit.config.ts`).
     3. Kategori tidak valid atau pesan kosong ditolak dengan HTTP 400 (`E002` / `VALIDATION_ERROR`).
3. **Skenario Regresi Journey Terkait (Isolasi Domain Order & Pembayaran)**:
   - *Langkah*:
     1. Buat invoice baru di `/app/order` (`POST /api/invoices` dengan `{ packageId }`), lalu kirim pengaduan kategori `invoice` di `/app/support` yang menyebutkan kode `INV-XXXXXXXX` invoice tersebut.
     2. Periksa status invoice di database dan di `/app/order`, lanjutkan pembayaran gateway (`POST /api/invoices/:id/pay`) atau unggah bukti manual (`POST /api/invoices/:id/proof`), serta verifikasi unauthenticated checkout di `/checkout`.
   - *Ekspektasi*:
     1. Pengiriman tiket support sama sekali tidak mengubah status invoice (`unpaid`), `amountIdr`, `points`, maupun `gatewayExpiredAt`.
     2. Alur pembuatan invoice server-side, pembayaran gateway, verifikasi signature webhook, unggah bukti transfer manual, dan auto-resume checkout pasca-login di `/checkout` tetap berfungsi normal tanpa regresi.
