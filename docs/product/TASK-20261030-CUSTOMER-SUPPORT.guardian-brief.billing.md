---
doc_type: guardian-brief
template_name: guardian-brief
unit_id: TASK-20261030-CUSTOMER-SUPPORT
feature: billing
guardian: guardian-billing
base_commit: eae82a680dc2fcff1df76836e1b11269878a8766
updated: 2026-10-30
---

# Guardian Brief: TASK-20261030-CUSTOMER-SUPPORT — Fitur Dompet Koin & Ledger (Billing)

Tanggal: 2026-10-30 · Guardian: `guardian-billing` · Status: Pre-Flight Brief

## Unit
- **Unit ID**: `TASK-20261030-CUSTOMER-SUPPORT`
- **Judul Permohonan**: Halaman & Endpoint Bantuan Pelanggan (`/app/support` & `POST /customer/support`)
- **Tipe Perubahan**: `fitur_baru`
- **Deskripsi Ringkas**: Penambahan halaman pengaduan/bantuan pelanggan terautentikasi pada `/app/support` (diakses melalui menu akun bawah sidebar `apps/web/components/app-workspace.tsx` tepat di bawah menu Bahasa) beserta endpoint pengiriman email ke `support@satulabs.id` (`POST /api/support` -> `POST /customer/support`). Mendukung 5 kategori topik (`invoice`, `billing`, `generate`, `account`, `other`) termasuk keluhan tagihan/billing dan pemotongan saldo tanpa mengambil daftar referensi otomatis dari database dan tanpa memutasi saldo dompet/ledger.

## Journey Terdampak
- **Journey Utama**:
  - **Journey 1 (Invoice Dibayar → Kredit Poin → SSE Update Saldo di `app-workspace.tsx`)**: Shell aplikasi `apps/web/components/app-workspace.tsx:29-316` mengelola pembacaan saldo `useWallet()` (`apps/web/components/app-workspace.tsx:36`, `apps/web/hooks/use-wallet.ts:1-44`) dan koneksi global `EventSource("/api/invoices/events")` (`apps/web/components/app-workspace.tsx:67-101`).
  - **Journey 2 & 5 (Isolasi Ledger & Zero-Touch Financial Shield)**: Pengiriman pengaduan kategori `billing` (`[Bantuan: Tagihan & Billing]`) atau `generate` (`[Bantuan: Render & Pemotongan Saldo]`) bersifat murni pengiriman pesan email (`EmailPort`) + pencatatan `UserActivityLog` (`SUPPORT_REQUEST_SENT`), tanpa menyentuh tabel `Wallet`, `LedgerEntry`, maupun `Invoice`.
- **Langkah Spesifik**:
  - Modifikasi menu dropdown akun pengguna di `apps/web/components/app-workspace.tsx:190-298` untuk menyisipkan item navigasi `/app/support` tepat di bawah menu Bahasa (`apps/web/components/app-workspace.tsx:216-282`).
  - Navigasi pengguna dari halaman mana pun di bawah layout `/app/*` menuju `/app/support` yang tetap dibungkus oleh `AppWorkspace`.
- **Dampak Pengalaman Pengguna**:
  - Pelanggan dapat mengajukan komplain terkait tagihan/billing atau pemotongan koin langsung dari workspace dengan panduan placeholder dinamis tanpa mengganggu tampilan saldo Sparks (`wallet.available`) di kartu profil bawah sidebar (`apps/web/components/app-workspace.tsx:180-182`) dan tanpa memutus stream realtime SSE `/api/invoices/events`.

## Halaman & Endpoint Disentuh (owner/konsumen)
| Tipe | Path / Route | Peran Fitur Ini (Owner / Konsumen) | Detail Modifikasi / Panggilan |
|---|---|---|---|
| Komponen Shell | `apps/web/components/app-workspace.tsx` | Konsumen (`billing` untuk `useWallet` & SSE `/api/invoices/events`) | Menambahkan `Menu.Item` menuju `/app/support` tepat di bawah menu Bahasa tanpa mengubah `useEffect` SSE listener (`baris 67-101`) maupun hook `useWallet()` (`baris 36`). |
| Halaman | `/app/support` (`apps/web/app/app/support/page.tsx` -> `apps/web/views/app/support/`) | Konsumen tidak langsung (berada di dalam shell `AppWorkspace`) | Menampilkan form pengaduan dengan opsi kategori `billing`, `invoice`, `generate`, `account`, `other`. Dilarang memanggil kueri daftar invoice/ledger otomatis atau memicu mutasi dompet. |
| Endpoint | `POST /api/support` -> `POST /customer/support` | Non-Billing (Owner: `home` / `auth` session context) | Menerima JSON body `{ category, message }`, mengambil identitas mutlak dari `session.userId`, mengirim email via `EmailPort`, dan mencatat `UserActivityLog` (`SUPPORT_REQUEST_SENT`). **Zero interaksi** ke `packages/wallet` atau `apps/api/src/wallet/service.ts`. |

## Invariant Wajib Dijaga
- [ ] **Zero Mutation pada `Wallet`, `LedgerEntry`, dan `Invoice` (Zero-Touch Financial Shield)**: Endpoint `POST /customer/support` maupun tampilan `/app/support` **dilarang keras** memanggil fungsi mutasi buku besar (`holdForJob`, `captureJob`, `releaseJob`, `adjustWallet` di `packages/wallet/src/ledger.ts:97-257`) atau mengubah status `Invoice` (`apps/api/src/wallet/service.ts:512-716`). Pengaduan kategori `billing`, `invoice`, atau `generate` tidak boleh melakukan auto-refund, auto-release hold, atau auto-cancel invoice.
- [ ] **Keutuhan Koneksi SSE `/api/invoices/events` & Larangan Mutlak Client Polling (ADR & `AGENTS.md`)**: Modifikasi pada `apps/web/components/app-workspace.tsx` **wajib** mempertahankan `useEffect` SSE listener (`apps/web/components/app-workspace.tsx:67-101`) tetap stabil (hanya bergantung pada `[queryClient]`). Dilarang menambahkan `refetchInterval` pada `useWallet` (`apps/web/hooks/use-wallet.ts:16-29`) atau `setInterval` fetch saldo/invoice di `/app/support` maupun `app-workspace.tsx`.
- [ ] **Kebenaran Saldo via Agregasi SQL SUM (`computeBalance`)**: Tampilan saldo Sparks di sidebar `app-workspace.tsx:180-182` (`{wallet.available.toLocaleString()} Sparks`) harus tetap bersumber dari `useWallet()` (`GET /api/wallet` -> `GET /customer/coin` di `apps/api/src/routes/wallet.ts:122-128` -> `computeBalance` di `packages/wallet/src/ledger.ts:32-63`), tanpa memanipulasi state lokal saldo di sisi klien.
- [ ] **Zero Database Query ke Tabel `Invoice` / `LedgerEntry` pada Halaman Support**: Sesuai keputusan produk yang telah dikunci, halaman `/app/support` tidak mengambil daftar referensi otomatis dari DB (`GET /api/invoices` atau `GET /api/wallet/ledger`). Hal ini menjaga isolasi beban query database billing dan menghindari pelanggaran paginasi server-side (ADR 0018).
- [ ] **Zero Schema Change pada Prisma (`prisma/schema.prisma`)**: Tidak boleh ada perubahan model `Wallet` (`baris 140-148`), `LedgerEntry` (`baris 240-258`), `Invoice` (`baris 260-295`), maupun `AuditLog` (`baris 320-333`). Pencatatan aktivitas pengaduan menggunakan tabel eksisting `UserActivityLog` via `recordUserActivity` (`apps/api/src/activity/service.ts:16-49`) dengan `action: "SUPPORT_REQUEST_SENT"`.
- [ ] **Larangan Inline Styles di `apps/web` (ADR 0011)**: Penambahan item menu Bantuan di `apps/web/components/app-workspace.tsx` dan komponen di `apps/web/views/app/support/` wajib menggunakan komponen Mantine dan CSS module (`app-workspace.module.css`), tanpa menambah `style={{ ... }}` baru.

## Known Pitfalls
- **Potensi Kesalahan 1: Re-mount atau Memutus Koneksi SSE `/api/invoices/events` saat Edit `app-workspace.tsx`**
  - *Deskripsi*: Menambahkan state atau dependensi baru (seperti `pathname`, `locale`, atau state menu) ke dependency array `useEffect` SSE di `apps/web/components/app-workspace.tsx:67-101`, yang menyebabkan koneksi `EventSource("/api/invoices/events")` terputus dan dibuat ulang setiap kali pengguna berpindah halaman ke `/app/support` atau membuka menu bahasa/bantuan.
  - *Cara Menghindari*: Jangan menyentuh blok `useEffect` SSE (`apps/web/components/app-workspace.tsx:67-101`). Pastikan perubahan pada `app-workspace.tsx` terisolasi hanya pada penambahan key translasi/navigasi dan `Menu.Item` menuju `/app/support` di dalam `Menu.Dropdown`.
- **Potensi Kesalahan 2: Menambahkan Side-Effect Refund/Cancel Otomatis pada Kategori `billing` / `invoice` / `generate`**
  - *Deskripsi*: Developer backend secara keliru mencoba "membantu" pengguna dengan memanggil `releaseJob` atau `cancelInvoiceForUser` ketika menerima laporan kategori `generate` atau `invoice` di `POST /customer/support`.
  - *Cara Menghindari*: Endpoint `POST /customer/support` hanya boleh memvalidasi sesi (`session.userId`), memvalidasi payload `{ category, message }`, memeriksa rate-limit, mengirim email via `EmailPort`, dan mencatat `recordUserActivity`. Segala bentuk penyesuaian saldo atau pembatalan tagihan tetap harus melalui kurasi manual admin (`POST /admin/topup/poin/:userId` atau `/admin/invoices/:id/*`).
- **Potensi Kesalahan 3: Mengambil Daftar Invoice/Ledger Tanpa Paginasi untuk Dropdown Referensi**
  - *Deskripsi*: Menambahkan fetch `GET /api/invoices` atau `GET /api/wallet/ledger` di `/app/support` untuk memilih ID transaksi yang dikeluhkan.
  - *Cara Menghindari*: Patuhi hasil keputusan produk bahwa `/app/support` hanya menyediakan pilihan 5 kategori topik (`Select`) dengan placeholder dinamis yang memandu pengguna mengetik detail keluhan secara manual di `Textarea`, tanpa query daftar referensi ke database.

## Skenario Wajib Diuji QA
1. **Skenario Positif (Integritas Saldo & Navigasi `/app/support` di `AppWorkspace`)**:
   - *Langkah*: Login sebagai pelanggan yang memiliki saldo koin aktif (`available > 0`), perhatikan angka Sparks pada kartu akun di bawah sidebar (`app-workspace.tsx`), klik kartu akun, pastikan item menu Bantuan/Support muncul tepat di bawah menu Bahasa, klik menuju `/app/support`, pilih kategori `billing` (`Tagihan & Billing`) atau `generate` (`Render & Pemotongan Saldo`), isi pesan keluhan, dan kirim (`POST /api/support`).
   - *Ekspektasi*: Permintaan berhasil (`200 OK`), email terkirim ke `support@satulabs.id` dengan subjek `[Bantuan: Tagihan & Billing] - <email_pelanggan>`, aktivitas `SUPPORT_REQUEST_SENT` tercatat di `UserActivityLog`, dan saldo koin pengguna (`GET /customer/coin` / `wallet.available` & `wallet.held`) serta daftar `LedgerEntry` tetap **identik sebelum dan sesudah** pengiriman form (zero mutation).
2. **Skenario Negatif (Pencegahan Manipulasi Payload & Rate Limit 5x / 30 Menit)**:
   - *Langkah*: Kirim request `POST /api/support` dengan menyisipkan field tambahan berbahaya pada body JSON seperti `{ "category": "billing", "message": "Tolong refund 500 poin", "userId": "user-lain", "amount": 500, "points": 500, "invoiceId": "inv-123" }`, serta kirim lebih dari 5 kali berturut-turut dalam 30 menit.
   - *Ekspektasi*: Backend mengabaikan field di luar kontrak (`userId`, `amount`, `points`, `invoiceId`), mengambil identitas mutlak dari `session.userId` (bebas IDOR sesuai ADR 0014), tidak menyentuh `Wallet`/`LedgerEntry`, dan menolak request ke-6 dengan HTTP 429 sesuai konfigurasi `rate-limit.config.ts`.
3. **Skenario Regresi Journey Terkait (Kelangsungan SSE `/api/invoices/events` & Tanpa Polling)**:
   - *Langkah*: Buka halaman `/app/support`, buka tab Network di DevTools browser, amati koneksi `EventSource` ke `/api/invoices/events` dan request ke `/api/wallet`. Sementara pengguna berada di halaman `/app/support`, lakukan persetujuan invoice (`POST /admin/invoices/:id/approve`) atau penyesuaian saldo (`POST /admin/topup/poin/:userId`) dari sesi admin.
   - *Ekspektasi*: Koneksi SSE `/api/invoices/events` tetap terbuka stabil (tidak terputus saat navigasi ke `/app/support`), tidak ada polling berulang (`setInterval` / `refetchInterval`) ke `/api/wallet`, dan saat event SSE `invoice_updated` masuk, angka Sparks di kartu bawah sidebar `app-workspace.tsx` langsung ter-update secara realtime (*event-driven*).
