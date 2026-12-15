# Panduan Konfigurasi Operasional DNS & Autentikasi Email (Opsi 3)

Dokumen ini menyediakan panduan operasional langkah demi langkah bagi pengelola domain dan infrastruktur SatuLabs untuk menyelaraskan catatan DNS publik domain `satulabs.id` dengan server pengirim email `smtp.sumopod.com` pada IP `43.165.198.116`.

Penataan ini mengacu pada standar wajib **Google & Yahoo Sender Requirements 2024** agar seluruh email transaksional (OTP login, verifikasi akun, reset password) masuk langsung ke **Primary Inbox** pengguna tanpa terlempar ke folder SPAM.

---

## 1. Spesifikasi Teknis Konfigurasi DNS

| Jenis Record | Host / Nama | Tipe | Nilai / Konten Target | Keterangan |
|---|---|---|---|---|
| **SPF** | `@` (satulabs.id) | `TXT` | `v=spf1 ip4:43.165.198.116 include:_spf.mail.hostinger.com ~all` | Mengesahkan IP Tencent Cloud & relay Hostinger |
| **DKIM** | `mail._domainkey` | `TXT` | `v=DKIM1; k=rsa; p=<PUBLIC_KEY_BASE64>` | Kunci publik RSA 2048-bit untuk verifikasi kriptografis |
| **DMARC** | `_dmarc` | `TXT` | `v=DMARC1; p=none; sp=none; rua=mailto:postmaster@satulabs.id; aspf=r; adkim=r` | Kebijakan pelaporan dan proteksi spoofing domain |
| **FCrDNS (A)** | `smtp.sumopod.com` | `A` | `43.165.198.116` | Konfirmasi maju FCrDNS |
| **rDNS (PTR)** | `43.165.198.116` | `PTR` | `smtp.sumopod.com` | Didaftarkan melalui konsol VPS Tencent Cloud |

---

## 2. Langkah Demi Langkah Penyiapan

### Langkah 2.1: Pembaruan SPF Record (Panel DNS Hostinger/Cloudflare)
1. Buka dashboard DNS management untuk domain `satulabs.id`.
2. Cari record TXT SPF yang sudah ada (`v=spf1 ...`).
3. Ubah nilai record menjadi:
   ```text
   v=spf1 ip4:43.165.198.116 include:_spf.mail.hostinger.com ~all
   ```
4. Simpan perubahan. TTL disarankan 300 - 3600 detik.

---

### Langkah 2.2: Pendaftaran Reverse DNS (PTR) di Tencent Cloud Console
Google dan Yahoo 2024 mewajibkan prinsip **Forward-Confirmed Reverse DNS (FCrDNS)**:
1. Pastikan record DNS `A` untuk `smtp.sumopod.com` telah mengarah ke `43.165.198.116`.
2. Masuk ke konsol manajemen VPS Tencent Cloud (lokasi region Jakarta tempat server `43.165.198.116` berada).
3. Buka menu **Elastic IP (EIP)** atau **CVM Instance Details** > **Reverse DNS (PTR)**.
4. Ajukan/setel PTR record untuk IP `43.165.198.116` agar memetakan ke:
   ```text
   smtp.sumopod.com
   ```
5. Tunggu propagasi rDNS (biasanya 1 - 24 jam).

---

### Langkah 2.3: Pembuatan Kunci DKIM RSA 2048-bit & Pemasangan

#### A. Generate Pasangan Kunci RSA (Jalankan di Server / Terminal)
```bash
# 1. Buat private key RSA 2048-bit
openssl genrsa -out dkim_private.pem 2048

# 2. Ekstrak public key dalam format DER/Base64
openssl rsa -in dkim_private.pem -pubout -out dkim_public.pem

# 3. Tampilkan string public key bersih untuk DNS
grep -v "^---" dkim_public.pem | tr -d '\n'
```

#### B. Publikasi Public Key ke DNS Panel
1. Tambahkan record DNS baru:
   - **Tipe**: `TXT`
   - **Nama / Host**: `mail._domainkey` (atau `mail._domainkey.satulabs.id`)
   - **Nilai**:
     ```text
     v=DKIM1; k=rsa; p=<HASIL_STRING_LANGKAH_3_DI_ATAS>
     ```
2. Simpan record DNS.

#### C. Injeksi Private Key ke Lingkungan Produksi (`.env`)
1. Buka file `.env` di lingkungan deployment backend:
   ```bash
   # Konversi private key menjadi satu baris string dengan escape \n
   awk '{printf "%s\\n", $0}' dkim_private.pem
   ```
2. Tambahkan variabel lingkungan berikut ke file `.env`:
   ```env
   DKIM_DOMAIN_NAME=satulabs.id
   DKIM_KEY_SELECTOR=mail
   DKIM_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\nMIIEpQIBAAKCAQEA...\n-----END RSA PRIVATE KEY-----"
   SMTP_REPLY_TO=support@satulabs.id
   ```
3. Restart kontainer backend:
   ```bash
   docker compose restart api worker
   ```

---

### Langkah 2.4: Pembaruan Record DMARC
1. Pada DNS management `satulabs.id`, tambahkan atau perbarui record TXT:
   - **Nama / Host**: `_dmarc` (atau `_dmarc.satulabs.id`)
   - **Tipe**: `TXT`
   - **Nilai**:
     ```text
     v=DMARC1; p=none; sp=none; rua=mailto:postmaster@satulabs.id; aspf=r; adkim=r
     ```
2. Kebijakan `p=none` memungkinkan pengawasan laporan tanpa memblokir email sah selama masa adaptasi. Setelah reputasi email stabil, kebijakan dapat dinaikkan ke `p=quarantine` atau `p=reject`.

---

## 3. Skrip Verifikasi Otomatis

Untuk memverifikasi kesiapan DNS kapan saja, jalankan script diagnostik otomatis dari root proyek:

```bash
npx tsx scripts/verify-email-dns.mts
```

Script akan mencetak tabel status:
- Status SPF Record
- Status Reverse DNS (PTR)
- Status FCrDNS Forward Confirmation
- Status DKIM Public Key TXT Record
- Status DMARC Record

Jika seluruh status bertanda `PASS`, reputasi pengiriman domain SatuLabs telah memenuhi standar industri modern.
