# Dokumen Desain: Kampanye Meta Ads & Pelacakan Atribusi Pengguna (Target 100 Pengguna)

**Tanggal**: 1 November 2026  
**Status**: Draf Telah Divalidasi Builder Check  
**Target Utama**: Mengakuisisi 100 pengguna baru terverifikasi di SatuLabs (`satulabs.id`) hingga 31 Desember 2026 via Meta Ads (Instagram & Facebook Reels) dan pelacakan atribusi pasti.

---

## 1. Latar Belakang & Tujuan
SatuLabs membutuhkan akselerasi akuisisi pengguna baru untuk menjaring sampel pengguna riil sebanyak 100 akun aktif/terdaftar hingga akhir Desember 2026. Kampanye ini dirancang menggunakan kanal berbayar mikro (*Meta Ads Manager*) dengan penempatan spesifik pada video vertikal (Reels) yang mengarahkan trafik langsung ke `https://satulabs.id`.

### Kriteria Keberhasilan (Success Metrics)
1. **Volume & Kualitas Akun**: Tercapainya minimal 100 pengguna baru **terverifikasi email** (`emailVerifiedAt != null`) sebelum 31 Desember 2026.
2. **Efisiensi Biaya**: Rata-rata *Cost Per Acquisition (CPA)* registrasi berada di rentang Rp 5.000 – Rp 15.000 per user (Total anggaran eksperimen: Rp 500.000 – Rp 1.500.000).
3. **Atribusi Pasti (Exact Attribution)**: Sistem SatuLabs mencatat secara persis bahwa pengguna tersebut berasal dari kampanye Meta Ads melalui parameter UTM yang tersimpan di database saat registrasi pertama kali (*immutable first-touch*).

---

## 2. Alur Pengaturan Meta Ads Manager (Operasional Pemasaran)

### A. Tahap 1: Fondasi Akun & Pembayaran
1. Buka [business.facebook.com](https://business.facebook.com) dan buat/pilih **Meta Business Portfolio**.
2. Masuk ke menu **Pengaturan Bisnis -> Akun Iklan (Ad Accounts)** -> Buat Akun Iklan Baru:
   - Nama Akun: `SatuLabs - Growth ID`
   - Zona Waktu: `Asia/Jakarta (GMT+7)`
   - Mata Uang: **IDR (Rupiah Indonesia)** *(Penting: jangan pilih USD agar terhindar dari konversi valas & fee kartu kredit)*.
3. Hubungkan Halaman Facebook & Akun Instagram resmi SatuLabs (atau buat Halaman Bisnis Facebook baru berjudul "SatuLabs").
4. Masuk ke menu **Metode Pembayaran**:
   - Tambahkan metode pembayaran lokal Indonesia: Kartu Debit Online (BCA/Mandiri/BRI yang aktif fitur debit online) atau E-Wallet (DANA/GoPay).

### B. Tahap 2: Struktur Kampanye Iklan di Ads Manager
Navigasi ke [adsmanager.facebook.com](https://adsmanager.facebook.com):

#### 1. Level Kampanye (Campaign Level)
* **Tujuan Kampanye (*Campaign Objective*)**: **Lalu Lintas (Traffic)** — *Pilihan builder yang disarankan: Memaksimalkan klik tautan berkualitas tinggi tanpa perlu menanam skrip pelacak pihak ketiga (Meta Pixel) di aplikasi, menjaga kecepatan muat, dan mematuhi privasi lokal*.
* **Kategori Iklan Khusus**: Tidak ada (kosongkan).
* **Anggaran Kampanye Advantage (Advantage Campaign Budget)**: Aktifkan.
  - Anggaran Harian: **Rp 35.000 – Rp 50.000 per hari**.

#### 2. Level Kumpulan Iklan (Ad Set Level)
* **Lokasi Konversi**: Situs Web (`Website`).
* **Penjadwalan**: Mulai segera, tanpa batas tanggal akhir kaku (dimatikan manual saat kuota 100 user terverifikasi tercapai).
* **Pemirsa (*Audience Targeting*)**:
  - Lokasi: **Indonesia** (Kawasan perkotaan pulau Jawa, Sumatera, Bali, Sulawesi).
  - Usia: **19 – 42 tahun**.
  - Jenis Kelamin: Semua (Pria & Wanita).
  - Penargetan Terperinci (*Detailed Targeting*): Minat pada *Content Creation*, *Online Shopping*, *Graphic Design*, *Photography*, *Digital Marketing*, *Small Business*.
* **Penempatan (*Placements*)**: Pilih **Penempatan Manual (Manual Placements)**:
  - Hapus centang Audience Network dan Messenger.
  - Platform yang dicentang: **Instagram** dan **Facebook**.
  - Penempatan Khusus: **Instagram Reels** dan **Facebook Reels** (rasio vertikal 9:16).

#### 3. Level Materi Iklan (Ad Level)
* **Identitas**: Pilih Halaman Facebook SatuLabs & Akun Instagram SatuLabs.
* **Format**: Video Tunggal (9:16) atau Gambar Tunggal beresolusi tajam.
* **Materi Kreatif (Formula Video 15 Detik)**:
  - *Detik 0–3 (Hook)*: Teks tebal di layar: "Capek langganan AI visual mahal kena auto-debit dollar?"
  - *Detik 4–9 (Solusi)*: Rekaman layar ponsel mengetik prompt bahasa Indonesia -> dalam 5 detik hasil gambar/video HD muncul.
  - *Detik 10–15 (Call to Action)*: "Studio AI lokal pertama dengan bayar QRIS mikro Rp 15 ribuan. Coba gratis sekarang!"
* **Copywriting Teks Utama (*Primary Text*)**:
  > *"Bikin visual produk, konten video pendek, dan foto estetik dalam hitungan detik pakai bahasa Indonesia sehari-hari. Tanpa ribet kartu kredit luar negeri, bayar praktis pakai QRIS. Klaim generasi gratis pertama Anda sekarang!"*
* **Judul Singkat (*Headline*)**:
  > *"Studio AI Praktis Indonesia — Coba Gratis"*
* **Tombol Tindakan (*Call to Action Button*)**:
  > **Kunjungi Situs Web** (*Learn More*) — *Keputusan builder: Selaras dengan ADR 0013 di mana beranda tidak memunculkan modal pop-up pendaftaran secara otomatis, melainkan mengarahkan ke tombol CTA utama di Hero Section*.
* **URL Situs Web (Tujuan Tautan dengan UTM Builder)**:
  ```
  https://satulabs.id/?utm_source=meta_ads&utm_medium=reels&utm_campaign=target100_nov2026&utm_content=v1_qris
  ```

---

## 3. Kesiapan Teknis Sistem SatuLabs (SDLC & Engineering)

### A. First-Touch Attribution Tracking (Frontend `apps/web`)
1. **Penangkapan Parameter Kunjungan Pertama**:
   - Saat pengunjung membuka `satulabs.id` dengan URL yang membawa parameter UTM (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`) atau `document.referrer`:
   - Nilai disimpan ke dalam cookie/localStorage browser dengan masa kedaluwarsa 30 hari.
2. **Penyertaan pada Alur Pendaftaran**:
   - **Pendaftaran Email/Password (`POST /customer/register`)**: Parameter atribusi dikirimkan dalam body JSON.
   - **Pendaftaran Google OAuth (`POST /auth/google`)**: Parameter atribusi dikirimkan saat pembuatan akun baru dari payload Google OAuth.
   - **Kepatuhan Sesi Login Pengguna Lama**: Jika pengguna lama yang sudah terdaftar masuk kembali (*login*) melalui tautan iklan, data `source` utama pengguna tetap **bersifat kekal (*immutable first-touch*)** dan tidak ditimpa, melainkan hanya dicatat sebagai jejak di `UserActivityLog` agar metrik 100 pengguna baru tidak terdistorsi.

### B. Penyimpanan Sumber & Dashboard Admin (Backend `apps/api`)
1. **Skema & Database**:
   - Kolom `source` (misal: `"meta_ads"`, `"google"`, `"direct"`) dan `utmCampaign` disimpan pada profil pengguna atau relasi jejak atribusi.
2. **Penyaringan & Agregasi di Panel Admin (`/admin/users`)**:
   - Menampilkan badge sumber kedatangan (`source`) pada tabel pengguna.
   - Menyediakan kartu ringkasan progres kuota target: `Pengguna Meta Ads: X / 100 Terverifikasi`.
   - Mengikuti aturan ADR 0018: penyaringan sumber dan pengurutan dieksekusi secara server-side pada database query layer.

---

## 4. Panduan Eksekusi Langkah Demi Langkah (Checklist)

- [ ] **Langkah 1**: Registrasi/Verifikasi Meta Business Portfolio di `business.facebook.com`.
- [ ] **Langkah 2**: Pembuatan Akun Iklan IDR & pengikatan metode pembayaran debit online/e-wallet.
- [ ] **Langkah 3**: Penyiapan video materi iklan 9:16 (durasi 15 detik) atau banner 9:16 resolusi tinggi.
- [ ] **Langkah 4**: Pembuatan kampanye Traffic di Meta Ads Manager dengan tautan ber-UTM.
- [ ] **Langkah 5**: Implementasi modul penangkap UTM di frontend & backend SatuLabs via SDLC Orchestrator.
- [ ] **Langkah 6**: Penerbitan iklan (*Publish*) dan pemantauan metrik harian (CPC, CTR, Registrasi Baru Terverifikasi).
