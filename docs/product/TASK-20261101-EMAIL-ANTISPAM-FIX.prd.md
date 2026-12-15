---
doc_type: prd
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
author: sdlc-po
status: Approved Pre-Flight PRD
date: 2026-11-01
domain: auth
guardians:
  - guardian-auth
  - guardian-billing
  - guardian-generate
  - guardian-home
  - guardian-order
---

# Product Requirements Document (PRD): `TASK-20261101-EMAIL-ANTISPAM-FIX`
**Pembersihan Template Email Anti-Spam (Preheader & Kontras Rendah), Sanitasi Display Name Header Bantuan Pelanggan (`FROM_NAME_HAS_EMAIL`), serta Penyelarasan Hostinger SMTP SSL (`smtp.hostinger.com:465`) untuk Integritas FCrDNS & Deliverabilitas Kotak Masuk Utama**

---

## 1. Latar Belakang & Pernyataan Masalah (*Problem Statement*)

### 1.1 Konteks Operasional
Pada operasional platform SatuLabs (`satulabs.id`), email transaksional memegang peranan krusial dalam siklus hidup pengguna:
1. **Autentikasi & Keamanan Akun**: Pengiriman kode One-Time Password (OTP) 6-digit untuk verifikasi masuk perangkat baru (`A016`), tautan verifikasi email pendaftaran akun baru (`POST /customer/register`), dan tautan pemulihan kata sandi (`POST /auth/password-reset`).
2. **Kanal Bantuan & Pengaduan Pelanggan (*Customer Support*)**: Pengiriman tiket aduan dari formulir `/app/support` (`POST /customer/support`) ke kotak surat resmi bantuan operasional `support@satulabs.id`.
3. **Penyelarasan Dokumen Legal**: Pemberitahuan pembaruan ketentuan layanan dan privasi pengguna.

### 1.2 Akar Masalah Penalti Spam (*Spam Penalties Root Cause*)
Meskipun penyelarasan dasar SPF dan DKIM telah diinisiasi pada iterasi sebelumnya, pengujian lapangan dan laporan operasional menunjukkan bahwa email OTP ke penyedia email pelanggan resmi (`@yahoo.com`, `@ymail.com`, `@gmail.com`, `@googlemail.com`) serta email tiket pengaduan pelanggan ke kotak masuk helpdesk SatuLabs di Hostinger Webmail masih secara konsisten mendarat di folder **SPAM / Junk**, atau bahkan ditandai dengan peringatan kecurigaan (*suspicious / spoofing warning*).

Berdasarkan analisis heuristik anti-spam (SpamAssassin, Google Mail Heuristics, Yahoo Mail Filter, dan Spamhaus/RBL), ditemukan empat penalti spesifik:

1. **Penalti `HTML_FONT_LOW_CONTRAST` & `HTML_FONT_TINY` (Skor Spam Tinggi)**:
   - Pada `apps/api/src/mail/smtp.ts:58-60`, fungsi `renderEmailLayout` membungkus teks preheader dengan elemen:
     ```html
     <div style="display: none; max-height: 0px; overflow: hidden; font-size: 1px; line-height: 1px; color: #0d0f14; mso-hide: all;">
       ${preheader}
     </div>
     ```
   - Warna latar belakang template utama adalah `#0d0f14` (`body style="... background-color: #0d0f14;"`).
   - Kombinasi `color: #0d0f14` di atas latar `#0d0f14` (rasio kontras 1:1 / nol kontras) bersamaan dengan `font-size: 1px` dan `line-height: 1px` dideteksi oleh mesin SpamAssassin sebagai trik *hidden keyword stuffing* / manipulasi konten tersembunyi yang lazim digunakan oleh spammer dan phisher.

2. **Penalti `FROM_NAME_HAS_EMAIL` (Heuristik Penyamaran Pengirim)**:
   - Pada `apps/api/src/mail/smtp.ts:253`, pengiriman email bantuan pelanggan (`sendSupportEmail`) menyusun header pengirim sebagai berikut:
     ```typescript
     const supportFrom = `"${cleanUserEmail} via SatuLabs" <${envelopeAddress}>`;
     ```
   - Format Display Name yang menyertakan karakter `@` mentah (misalnya `"customer@gmail.com via SatuLabs" <noreply@satulabs.id>`) secara langsung memicu aturan `FROM_NAME_HAS_EMAIL` pada mesin filter spam MTA penerima.
   - Filter MTA mengidentifikasi pola ini sebagai upaya penyamaran identitas (*sender spoofing* / *phishing disguise*), karena alamat email domain pihak ketiga (`gmail.com`) diletakkan di dalam display name domain pengirim resmi (`satulabs.id`).

3. **Penalti `RDNS_NONE` / Diskrepansi Integritas FCrDNS**:
   - Jika konfigurasi SMTP relay tidak terikat pada Fully Qualified Domain Name (FQDN) dengan PTR (*Reverse DNS*) dan FCrDNS (*Forward-Confirmed reverse DNS*) yang valid, server penerima (khususnya Yahoo dan Google berdasarkan pedoman pengirim 2024) langsung membuang atau mengklasifikasikan pesan sebagai spam.
   - Layanan hosting email resmi SatuLabs dikelola di Hostinger. Dengan demikian, konfigurasi transporter SMTP wajib diselaraskan secara konsisten ke relay resmi Hostinger (`smtp.hostinger.com:465`) dengan enkripsi SSL/TLS langsung (*Implicit TLS*, `secure: true`).

4. **Kerapuhan Unit Test Eksisting**:
   - Berkas pengujian unit `apps/api/src/mail/smtp.test.ts` baris 57 masih memverifikasi `assert.ok(html.includes("font-size: 1px"))` dan baris 120 memverifikasi `assert.equal(sentOptions.from, '"customer@gmail.com via SatuLabs" <noreply@satulabs.id>')`. Pengujian ini mengunci perilaku lama yang cacat dan wajib diperbarui agar mencerminkan standar anti-spam baru.

### 1.3 Keputusan Solusi
Pengguna telah menetapkan pemilihan **Opsi A**:
- Membersihkan template layout email dari seluruh manipulasi kontras rendah (`color: #0d0f14`) dan ukuran font mini (`font-size: 1px`), beralih ke pola kontainer preheader tersembunyi standar modern yang ramah spam filter.
- Mensanitasi Display Name pada header pengirim bantuan (`sendSupportEmail`) agar bersih 100% dari karakter `@` (`FROM_NAME_HAS_EMAIL` fix), dengan mengandalkan nama tampilan akun atau prefix nama pengguna, serta memastikan alamat email pengguna tetap utuh pada header `Reply-To`.
- Menyelaraskan konfigurasi koneksi transporter SMTP ke relay resmi Hostinger (`smtp.hostinger.com:465`, `secure: true`) untuk menjamin keselarasan FCrDNS dan PTR.

---

## 2. Perilaku yang Terlihat Pengguna (*User-Visible Behavior*)

1. **Email OTP & Verifikasi Mendarat Langsung di Kotak Masuk Utama (*Primary Inbox*)**:
   - Pengguna baru yang mendaftar atau pengguna terdaftar yang masuk dari peramban baru menerima email OTP verifikasi secara instan (< 5-10 detik) langsung di Inbox utama akun `@gmail.com` dan `@yahoo.com` tanpa harus memeriksa folder Spam atau Junk.
2. **Eliminasi Penguncian Akun (*Lockout*) & Rate Limit Berulang**:
   - Karena email diterima secara cepat, pengguna tidak lagi berulang kali menekan tombol *"Kirim Ulang OTP"*. Hal ini mencegah terpicunya blokir laju panggilan `A008` (maksimal 3x per 30 menit) dan penguncian kode OTP permanen `A004` (3x kesalahan input).
3. **Tiket Aduan Pelanggan Tiba di Inbox Helpdesk Operasional**:
   - Pengaduan yang dikirim melalui `/app/support` diterima langsung di inbox `support@satulabs.id` dengan tampilan nama pengirim yang rapi dan profesional (misalnya `Budi Santoso via SatuLabs` atau `budi.santoso via SatuLabs`).
   - Tim helpdesk operasional dapat langsung mengeklik tombol *Reply* di antarmuka email client mereka untuk membalas ke alamat email asli pengguna secara otomatis berkat header `Reply-To` yang presisi.
4. **Tampilan Pratinjau Inbox (*Email Snippet*) Bersih dan Informatif**:
   - Pada daftar inbox pengguna di aplikasi Gmail, Yahoo Mail, atau Apple Mail, teks ringkasan (*snippet*) menampilkan inti pesan yang relevan (seperti kode OTP atau ringkasan topik pengaduan), bukan cuplikan footer atau karakter kosong yang rusak.
5. **Jaminan Nol Gangguan pada Saldo Dompet Koin & Inferensi AI Studio**:
   - Pengguna yang mengajukan aduan terkait kendala saldo koin (*Billing*) atau kendala inferensi visual (*Generate*) dipastikan tidak mengalami perubahan saldo koin secara tidak sah (Zero Mutation).
   - Antrean inferensi AI di `/app/generate` tetap berjalan normal dan terisolasi tanpa interupsi dari proses transmisi email.

---

## 3. Kebutuhan Non-Fungsional (*Non-Functional Requirements / NFR*)

1. **Kepatuhan Format Header RFC 5322 & RFC 2822**:
   - Header `From` wajib memiliki format baku `"Display Name" <envelope@domain>`. Display Name dilarang keras mengandung karakter `@`, karakter kontrol CRLF (`\r`, `\n`), tanda kurung sudut (`<`, `>`), atau kutip tak seimbang.
   - Header `Reply-To` wajib menyertakan alamat email valid pengguna yang disanitasi.
   - Header `Message-ID` wajib berformat kanonik `<auth-${scope}-${timestamp}-${uuid}@satulabs.id>`.
2. **Kepatuhan Aturan Anti-Spam (RFC & Heuristik Mesin Filter)**:
   - **Zero Low Contrast Trap**: Tidak boleh ada teks dengan rasio kontras mendekati 1:1 terhadap latar belakang (menghapus `color: #0d0f14;` pada background `#0d0f14`).
   - **Zero Tiny Font Trap**: Tidak boleh ada deklarasi `font-size: 1px` atau `line-height: 1px` untuk menyembunyikan teks.
   - **Zero Email in From Name**: Display Name pada header `From` tidak boleh memuat format alamat email (peniadaan skor `FROM_NAME_HAS_EMAIL`).
   - **MIME Multipart/Alternative**: Seluruh email wajib menyertakan payload `text/plain` dan `text/html` secara bersamaan.
3. **Integritas FCrDNS & Konektivitas Hostinger SMTP Port 465**:
   - Transporter NodeMailer wajib mendukung mode Implicit TLS port 465 (`secure: true`).
   - Helper deteksi port `smtpSecure()` harus secara deterministik menghasilkan `true` apabila `SMTP_PORT` bernilai 465.
   - Batas waktu koneksi (*connection timeout*) dibatasi maksimal 10 detik agar tidak memblokir thread HTTP event loop Fastify.
4. **Pencegahan Celah Keamanan IDOR & Email Header Injection (ADR 0014)**:
   - Data pengirim email tiket bantuan (ID Pengguna dan Email Pengguna) wajib diambil secara mutlak dari sesi server aktif (`session.userId` -> `user.email`). Parameter manipulasi pada HTTP body klien wajib diabaikan secara mutlak.
   - Token header disanitasi ketat melalui `sanitizeHeaderToken` untuk mencegah eksploitasi CRLF Injection pada protokol SMTP.
5. **Prinsip Port & Adapter Independence (ADR 0012)**:
   - Seluruh perubahan logika transmisi email hanya boleh berada di dalam adapter `apps/api/src/mail/smtp.ts`.
   - Kontrak `EmailPort` pada `packages/core/src/ports/email.ts` wajib tetap stabil tanpa modifikasi signature.

---

## 4. User Stories & Acceptance Criteria (Gherkin Given / When / Then)

### US-01: Penerimaan Email Transaksional Autentikasi Bersih dari Pemicu Spam (Preheader Sanitization & Inbox Deliverability)
**Sebagai** pengguna atau calon pengguna platform SatuLabs yang menggunakan domain email resmi (`@gmail.com`, `@yahoo.com`),  
**Saya ingin** menerima email kode OTP login perangkat baru, email aktivasi pendaftaran akun, dan email pemulihan kata sandi langsung di Inbox utama secara instan,  
**Sehingga** saya dapat menyelesaikan proses masuk atau pemulihan akun tanpa perlu mencari ke folder Spam/Junk atau mengalami pemblokiran laju permintaan (rate limit).

#### Acceptance Criteria (Gherkin)
```gherkin
Scenario: AC-01.1 — Eliminasi Properti CSS Pemicu Spam pada Preheader Template Email
  Given sistem hendak merender layout email transaksional melalui fungsi "renderEmailLayout" di "apps/api/src/mail/smtp.ts"
  When markup HTML email dihasilkan
  Then kontainer preheader TIDAK MEMUAT properti "font-size: 1px" maupun "line-height: 1px"
  And kontainer preheader TIDAK MEMUAT manipulasi warna kontras rendah "color: #0d0f14" yang identik dengan warna latar belakang
  And preheader disembunyikan menggunakan styling standar ramah anti-spam:
    """
    display: none; max-height: 0px; overflow: hidden; mso-hide: all;
    """
  And teks preheader tetap terbaca sebagai ringkasan cuplikan (snippet) pada klien email penerima

Scenario: AC-01.2 — Pengiriman Email OTP Perangkat Baru Berhasil Mendarat di Inbox Utama
  Given pengguna terdaftar melakukan login dari peramban baru yang memicu tantangan OTP (kode error "A016")
  When backend memanggil "mailer.sendOtp(email, code)"
  Then email terkirim dengan subjek baku Bahasa Indonesia "Kode Verifikasi Masuk - SatuLabs"
  And body email menyertakan versi HTML bersih dan versi teks polos (text/plain)
  And header email memuat "From: SatuLabs <noreply@satulabs.id>"
  And header email memuat "Reply-To: support@satulabs.id"
  And email tiba di Inbox utama akun "@gmail.com" dan "@yahoo.com" tanpa penalti "HTML_FONT_LOW_CONTRAST" atau "HTML_FONT_TINY"

Scenario: AC-01.3 — Pengiriman Email Aktivasi Akun dan Reset Sandi Bebas dari Jebakan Spam
  Given calon pengguna melakukan registrasi akun baru ("POST /customer/register") atau pengguna meminta reset sandi ("POST /auth/password-reset")
  When sistem memicu pengiriman email aktivasi ("sendVerificationEmail") atau email pemulihan sandi ("sendPasswordResetEmail")
  Then seluruh markup HTML yang dihasilkan menggunakan template layout baru yang bebas dari manipulasi kontras rendah
  And tautan pada email mengarahkan ke halaman frontend resmi "https://satulabs.id"
  And email mendarat di Inbox penerima tanpa peringatan phishing atau unverified sender dari Gmail/Yahoo
```

---

### US-02: Sanitasi Display Name Header Bantuan Pelanggan (Pemberantasan Penalti `FROM_NAME_HAS_EMAIL`)
**Sebagai** pengguna SatuLabs yang mengirimkan permohonan bantuan melalui formulir `/app/support`,  
**Saya ingin** tiket pengaduan saya terkirim ke tim helpdesk SatuLabs dengan identitas pengirim yang bersih dan alamat balasan yang presisi,  
**Sehingga** laporan saya tidak dicurigai sebagai spam/spoofing dan tim support dapat langsung membalas ke email saya dengan satu klik.

#### Acceptance Criteria (Gherkin)
```gherkin
Scenario: AC-02.1 — Sanitasi Display Name Header From Menggunakan Nama Pengguna Resmi
  Given pengguna dengan "displayName: Ahmad Dahlan" dan "userEmail: ahmad@gmail.com" mengirimkan tiket bantuan via "POST /customer/support"
  When sistem memanggil "mailer.sendSupportEmail(params)" di "apps/api/src/mail/smtp.ts"
  Then Display Name pada header "From" diformat bersih menjadi:
    """
    "Ahmad Dahlan via SatuLabs" <noreply@satulabs.id>
    """
  And Display Name TIDAK MEMUAT karakter "@"
  And header "Reply-To" terisi alamat email pelanggan "ahmad@gmail.com"
  And MTA penerima tidak memberikan penalti skor spam "FROM_NAME_HAS_EMAIL"

Scenario: AC-02.2 — Fallback Aman Display Name untuk Pengguna Tanpa Nama Tampilan
  Given pengguna dengan profil tanpa nama tampilan ("displayName" kosong atau tidak terdefinisi) dan "userEmail: budi.santoso@yahoo.com" mengirimkan tiket bantuan
  When sistem memanggil "mailer.sendSupportEmail(params)"
  Then sistem mengekstrak username sebelum karakter "@" ("budi.santoso") atau menggunakan label ramah "Pelanggan SatuLabs"
  And Display Name pada header "From" diformat menjadi:
    """
    "budi.santoso via SatuLabs" <noreply@satulabs.id>
    """
  And karakter "@" maupun domain "yahoo.com" TIDAK MUNCUL di dalam Display Name
  And header "Reply-To" tetap mengarah ke "budi.santoso@yahoo.com"

Scenario: AC-02.3 — Pencegahan SMTP Header Injection pada Parameter Header
  Given pengguna mengirimkan data bantuan dengan nama tampilan atau email yang disusupi karakter kontrol jahat:
    """
    displayName: "Budi\r\nBCC: victim@target.com"
    """
  When sistem memproses pembuatan header email
  Then fungsi "sanitizeHeaderToken" membersihkan karakter "\r", "\n", '"', "<", ">", dan "\\"
  And string header "From" yang terbentuk terhindar secara mutlak dari injeksi baris baru (CRLF injection)
  And pesan tetap terkirim secara aman tanpa kompromi keamanan server SMTP
```

---

### US-03: Kepatuhan Transporter Hostinger SMTP Port 465 SSL/TLS (Integritas FCrDNS & Ketahanan Transmisi)
**Sebagai** sistem backend SatuLabs,  
**Saya ingin** koneksi transporter SMTP terhubung secara aman dan optimal ke relay resmi Hostinger pada port 465 dengan protokol SSL/TLS langsung,  
**Sehingga** seluruh surat keluar memiliki reputasi pengirim yang terverifikasi (FCrDNS & PTR) dan tidak mengalami timeout atau kegagalan transmisi.

#### Acceptance Criteria (Gherkin)
```gherkin
Scenario: AC-03.1 — Transporter NodeMailer Mengaktifkan Implicit TLS pada Port 465
  Given konfigurasi environment memuat "SMTP_HOST=smtp.hostinger.com" dan "SMTP_PORT=465"
  When fungsi pembentuk mailer menginisialisasi transporter NodeMailer
  Then opsi "secure" otomatis tervalidasi bernilai "true"
  And transporter terhubung langsung menggunakan enkripsi SSL/TLS (bukan STARTTLS yang rentan hang di port 465)
  And konfigurasi connection timeout diatur secara aman (maksimal 10-15 detik) untuk mencegah event-loop hanging

Scenario: AC-03.2 — Penanganan Graceful Saat Relay SMTP Mengalami Gangguan Sementara
  Given relay SMTP eksternal mengalami gangguan koneksi, handshake timeout, atau penolakan otentikasi
  When pengguna memicu pengiriman OTP ("POST /customer/login" atau "POST /auth/otp") atau tiket bantuan ("POST /customer/support")
  Then sistem menangkap kesalahan secara aman tanpa menyebabkan backend API mengalami crash atau unhandled rejection
  And sistem mengembalikan respon kesalahan terstandarisasi HTTP 503 dengan kode error "A005" ("EMAIL_UNAVAILABLE")
  And kredensial rahasia Hostinger ("SMTP_PASS") TIDAK PERNAH bocor ke dalam respon JSON maupun log publik
```

---

### US-04: Penegakan Invariant Platform (Zero Mutation, Anti-IDOR, & Kerahasiaan Vendor)
**Sebagai** pengawal integritas platform SatuLabs (*Feature Guardians*),  
**Saya ingin** perbaikan deliverabilitas email mematuhi seluruh batasan domain finansial, studio AI, dan keamanan data pengguna yang telah dikunci,  
**Sehingga** tidak terjadi mutasi koin yang tidak sah, tidak ada pembocoran vendor internal, dan celah spoofing identitas tertutup rapat.

#### Acceptance Criteria (Gherkin)
```gherkin
Scenario: AC-04.1 — Zero Mutation pada Dompet Koin & Ledger Finansial (Zero-Touch Financial Shield)
  Given pengguna memiliki saldo koin tertentu (misal: 100 Sparks available, 0 held)
  When pengguna mengirimkan tiket bantuan kategori billing atau invoice melalui "POST /customer/support"
  Then sistem murni mengirimkan email notifikasi tanpa mengeksekusi mutasi apapun pada tabel "Wallet" atau "LedgerEntry"
  And saldo koin pengguna setelah pengiriman tiket bantuan tetap sama persis (100 Sparks available, 0 held)
  And status transaksi invoice pengguna tidak mengalami perubahan otomatis di luar FSM pembayaran

Scenario: AC-04.2 — Pencegahan Mutlak IDOR & Manipulasi Identitas Pengirim Dukungan (ADR 0014)
  Given penyerang mengirimkan permohonan "POST /customer/support" dengan menyisipkan body manipulatif:
    """
    {
      "category": "generate",
      "message": "Refund koin saya",
      "userId": "korban_id_123",
      "userEmail": "korban@gmail.com"
    }
    """
  When backend Fastify memproses permintaan tersebut
  Then backend mengabaikan field "userId" dan "userEmail" dari body request
  And identitas pengirim diekstrak secara mutlak dari session cookie server ("session.userId")
  And email bantuan yang dikirimkan ke "support@satulabs.id" memuat ID dan alamat email pemilik sesi yang sah

Scenario: AC-04.3 — Kerahasiaan Mutlak Nama Model & Vendor Upstream
  Given sistem menyusun template email transaksional maupun email bantuan pelanggan
  When email dirender dalam format HTML dan teks polos
  Then DILARANG KERAS memuat nama model mentah atau nama vendor upstream ("OpenAI", "ByteDance", "Flux", "Siray", "Fal.ai", "Seedance", "Wan")
  And seluruh pesan hanya mencantumkan brand resmi "SatuLabs" dan domain "satulabs.id"

Scenario: AC-04.4 — Pencatatan Aktivitas Pengguna Bersifat Non-Blocking
  Given pengguna mengirimkan tiket bantuan pelanggan melalui "POST /customer/support"
  When sistem mencatat histori ke "UserActivityLog" dengan tipe "SUPPORT_REQUEST_SENT"
  Then proses pencatatan berjalan secara asinkron/non-blocking dalam blok pelindung try-catch
  And kegagalan pencatatan log tidak membatalkan pengiriman email atau menggagalkan status respon HTTP pelanggan
```

---

## 5. Batasan Ruang Lingkup (*Out of Scope & Hard Guardrails*)

Untuk menjaga fokus implementasi dan mencegah *scope creep*, batasan berikut ditegaskan secara eksplisit:

1. **DILARANG Mengubah Skema Basis Data (Zero Prisma Schema Change)**:
   - Tidak ada penambahan kolom, tabel, tipe enum, relasi, atau file migrasi Prisma baru. Berkas `prisma/schema.prisma` berada dalam zona terlarang (*forbidden path*).
2. **DILARANG Memodifikasi Logika Core Finansial & Ledger Poin**:
   - Seluruh berkas di bawah `packages/wallet/src/` (seperti `ledger.ts`) dan service transaksi finansial di `apps/api/src/wallet/service.ts` berada dalam status terkunci penuh (*Zero-Touch Financial Shield*).
3. **DILARANG Memodifikasi Logika Payment Gateway & Finite State Machine Invoice**:
   - Alur inisiasi invoice, webhook pembayaran (Midtrans, DANA, Xendit, DOKU), serta validasi bukti transfer manual di domain Order tidak disentuh sama sekali.
4. **DILARANG Memodifikasi Antarmuka UI (Zero Frontend Code Change)**:
   - Seluruh halaman dan komponen frontend di `apps/web/` (`/app/support`, `/checkout`, `/app/generate`, dll.) tetap menggunakan struktur yang ada. Perbaikan murni terlokalisasi di backend transporter `apps/api/src/mail/smtp.ts`.
5. **DILARANG Menyusupkan Logika Email ke Antrean Inferensi AI BullMQ**:
   - Worker inferensi visual BullMQ `generate` (`apps/worker/src/index.ts`) tetap terisolasi penuh dan dilarang dibebani tugas pengiriman email.
6. **DILARANG Mengubah Batasan Sesi Tunggal (`A019`) & Rate Limit OTP (`A008`)**:
   - Batasan keamanan pengiriman OTP (maksimal 3x per 30 menit) dan aturan satu sesi login per akun tetap ditegakkan secara utuh.
7. **Fitur Pengolahan Wajah Orang Nyata (*Face Swap Real People*) adalah Out of Scope**:
   - Sesuai dengan batasan etika dan risiko hukum platform pada `docs/catatan-risiko-hukum-platform.md`, fitur pengolahan wajah orang nyata tetap dilarang keras tanpa ADR baru.
8. **Larangan Polling / Refetch Interval di Frontend (AGENTS.md & ADR 0018)**:
   - Tidak diperkenankan menambahkan polling interval pada sisi klien.

---

## 6. Daftar Skenario QA yang Wajib Lolos (*QA Checks That Must Pass*)

Seluruh butir skenario pengujian di bawah ini disalin secara lengkap dan utuh dari bagian `## Skenario Wajib Diuji QA` pada lima Guardian Brief terdampak (`guardian-auth`, `guardian-billing`, `guardian-generate`, `guardian-home`, dan `guardian-order`) tanpa ada yang terlewat:

### 6.1 Skenario Pengujian Domain Autentikasi (`guardian-auth`)

1. **Skenario Positif (Happy Path — Deliverabilitas & Verifikasi Header Bebas Trigger Spam)**:
   - *Langkah*:
     1. Jalankan unit test `apps/api/src/mail/smtp.test.ts` menggunakan runner `tsx --test`.
     2. Verifikasi keluaran HTML dari `renderEmailLayout`:
        - Memastikan **TIDAK ADA** deklarasi CSS `font-size: 1px` maupun warna tersembunyi `color: #0d0f14`.
        - Memastikan preheader tetap ada di dalam HTML dengan penataan `display: none; max-height: 0px; overflow: hidden; mso-hide: all;`.
     3. Panggil `mailer.sendSupportEmail` dengan data pengguna `userEmail: "pelanggan@gmail.com"` dan `displayName: "Ahmad Dahlan"`.
        - Periksa header `from`: Harus berupa `"Ahmad Dahlan via SatuLabs" <noreply@satulabs.id>`.
        - Periksa header `replyTo`: Harus berupa `"pelanggan@gmail.com"`.
     4. Panggil `mailer.sendSupportEmail` dengan data pengguna tanpa `displayName` (`displayName: ""` atau `undefined`) dan `userEmail: "budi.santoso@yahoo.com"`.
        - Periksa header `from`: Harus berupa `"budi.santoso via SatuLabs" <noreply@satulabs.id>` (karakter `@` dan domain `yahoo.com` tidak muncul di Display Name).
        - Periksa header `replyTo`: Harus berupa `"budi.santoso@yahoo.com"`.
   - *Ekspektasi Kelulusan*: Seluruh pengujian lolos 100%, header `From` tidak mengandung karakter `@` pada Display Name, dan preheader HTML bersih dari skor spam `HTML_FONT_LOW_CONTRAST` dan `HTML_FONT_TINY`.

2. **Skenario Positif (Konektivitas Transporter Hostinger SMTP 465)**:
   - *Langkah*:
     1. Inisialisasi transporter dengan konfigurasi Hostinger (`SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`).
     2. Verifikasi opsi transporter yang dibentuk: `host: "smtp.hostinger.com"`, `port: 465`, `secure: true`.
     3. Kirim email uji coba (atau verifikasi fungsi `smtpSecure()`).
   - *Ekspektasi Kelulusan*: Transporter terbentuk dengan flag TLS aman (`secure: true`), siap mengeksekusi transmisi ke Hostinger tanpa handshake timeout.

3. **Skenario Negatif & Resilience (SMTP Failure Graceful Handling `A005`)**:
   - *Langkah*:
     1. Simulasikan kegagalan koneksi SMTP (misalnya koneksi ditolak atau timeout oleh upstream relay).
     2. Lakukan request `POST /customer/support`, `POST /customer/login` (yang memicu OTP), atau `POST /auth/password-reset`.
   - *Ekspektasi Kelulusan*: Backend menangani kesalahan SMTP secara aman dan mengembalikan kode respon terpusat HTTP `503 Service Unavailable` dengan kode `A005` (`EMAIL_UNAVAILABLE`), tanpa membocorkan pesan error mentah atau kredensial Hostinger ke respon JSON.

4. **Skenario Regresi Journey Terkait (Anti-IDOR & Single Session Persistence)**:
   - *Langkah*:
     1. Kirim `POST /customer/support` dengan body memuat parameter tiruan `userEmail: "hacker@evil.com"` dan `userId: "korban_id"`.
     2. Verifikasi email yang dikirim oleh sistem ke `support@satulabs.id`.
     3. Verifikasi alur login kredensial, verifikasi email aktivasi akun, dan alur reset sandi.
   - *Ekspektasi Kelulusan*:
     - Email bantuan yang dikirim tetap menggunakan identitas resmi dari sesi pelanggan aktif (`session.user.email` dan `session.user.id`). Field palsu dari body diabaikan secara mutlak.
     - Seluruh alur registrasi, OTP, dan reset sandi tetap beroperasi mulus dengan deliverabilitas yang meningkat.

---

### 6.2 Skenario Pengujian Domain Dompet Koin & Ledger (`guardian-billing`)

1. **Skenario Positif (Happy Path — Pengiriman Email Dukungan Topik Billing & Integritas Inbox)**:
   - *Langkah*:
     1. Login sebagai pelanggan yang memiliki saldo koin di akunnya.
     2. Catat saldo koin terkini via `GET /customer/coin` (misal 50 Sparks, held 0).
     3. Akses formulir `/app/support`, pilih kategori `billing` ("Tagihan & Billing"), ketik pesan konfirmasi transaksi, lalu kirim (`POST /customer/support`).
     4. Periksa kotak masuk tujuan (`support@satulabs.id`) dan log SMTP.
   - *Ekspektasi Kelulusan*:
     - Email berhasil terkirim melalui transport Hostinger (`smtp.hostinger.com:465`).
     - Header `From` tidak memuat karakter `@` di dalam Display Name (contoh: `"Budi via SatuLabs" <noreply@satulabs.id>` atau `"user123 via SatuLabs" <noreply@satulabs.id>`).
     - Header `Reply-To` terisi alamat email pelanggan dengan tepat.
     - Body HTML email tidak memuat atribut font 1px atau warna teks bergradasi rendah/identik dengan latar belakang.
     - Email lolos filter spam (skor SpamAssassin di bawah ambang batas) dan mendarat di **Inbox**.
     - Nilai saldo `available` dan `held` pada `GET /customer/coin` serta riwayat `LedgerEntry` tetap **sama persis sebelum dan sesudah pengiriman** (Zero Mutation).

2. **Skenario Negatif (Edge Case / Security — Sanitasi Header Injection & Percobaan Manipulasi Finansial)**:
   - *Langkah*:
     1. Kirim permohonan bantuan via `POST /customer/support` dengan memanipulasi payload HTTP untuk menyisipkan karakter baris baru (`\r\n`), tag HTML, atau karakter `@` berulang pada nama tampilan.
     2. Sertakan pula atribut saldo palsu pada JSON body: `{ "category": "billing", "message": "Refund please", "amount": 1000, "points": 1000 }`.
   - *Ekspektasi Kelulusan*:
     - Fungsi sanitasi `sanitizeHeaderToken` dan pembersihan Display Name menolak atau membersihkan karakter injeksi baris baru sehingga header email tidak terkompromi (*no SMTP header injection*).
     - Backend Fastify mengabaikan atribut keuangan (`amount`, `points`), tidak memicu penyesuaian saldo, dan tidak menyentuh tabel `Wallet` atau `LedgerEntry`.

3. **Skenario Regresi Journey Terkait (Billing & Ledger Regression Check)**:
   - *Langkah*:
     1. Jalankan pengujian mutasi buku besar koin yang ada: topup via approval admin (`POST /admin/invoices/:id/approve`), reservasi job AI Studio (`holdForJob`), dan penyelesaian job (`captureJob`).
     2. Verifikasi perhitungan saldo via `computeBalance` di `packages/wallet/src/ledger.ts`.
   - *Ekspektasi Kelulusan*:
     - Seluruh alur kalkulasi saldo, locking baris PostgreSQL `FOR UPDATE`, dan notifikasi SSE `/invoices/events` tetap berjalan 100% normal dan deterministik tanpa terpengaruh oleh perbaikan anti-spam pada lapisan SMTP.

---

### 6.3 Skenario Pengujian Domain Studio AI, Eksekusi Job & Media Library (`guardian-generate`)

1. **Skenario Positif (Happy Path — Deliverabilitas Support Kategori `generate` & Email OTP Bebas Spam)**:
   - *Langkah*:
     1. Login sebagai pengguna resmi, buka `/app/support`, pilih kategori `generate` (*Render & Pemotongan Saldo*), sertakan ID Job manual (contoh: `clx123job456`) dan rincian keluhan inferensi, lalu kirimkan.
     2. Periksa raw email yang tiba di mailbox support: pastikan Display Name header `From` tidak mengandung karakter `@` mentah (lolos rule `FROM_NAME_HAS_EMAIL`), `Reply-To` terisi email pelanggan, dan elemen preheader tidak lagi memakai font 1px atau warna teks sama dengan background (lolos rule `HTML_FONT_LOW_CONTRAST` & `HTML_FONT_TINY`).
     3. Simulasikan login dari browser baru untuk memicu tantangan OTP, pastikan email OTP mendarat di Inbox utama (bukan Spam) di akun `@gmail.com` dan `@yahoo.com`.
   - *Ekspektasi Kelulusan*: Seluruh email terkirim sukses, skor spam nol/rendah, dan tiket bantuan terkait kendala render tersampaikan lengkap dengan konteks ID Job.

2. **Skenario Negatif (Simulasi Gangguan Transporter SMTP & Keamanan Header Injection)**:
   - *Langkah*:
     1. Simulasikan kondisi kegagalan koneksi SMTP Hostinger (misal network timeout atau kredensial salah), lalu lakukan pengiriman tiket bantuan.
     2. Kirim tiket bantuan dengan alamat email pengguna yang menyertakan karakter berbahaya (CRLF `\r\n` atau tanda kurung sudut `<>`).
   - *Ekspektasi Kelulusan*:
     1. API Fastify merespons secara aman tanpa unhandled rejection/crash, mencatat log teredaksi, dan mengembalikan kode status galat terstandarisasi.
     2. Fungsi `sanitizeHeaderToken` membersihkan seluruh karakter berbahaya sehingga mencegah celah Email Header Injection.

3. **Skenario Regresi Journey Terkait (Isolasi Mutlak Studio Inferensi, Batas 1 Job Aktif, & Galeri Library)**:
   - *Langkah*:
     1. Submit 1 tugas inferensi visual di `/app/generate` (status `queued`/`running`), lalu submit tugas kedua dari tab lain.
     2. Simulasikan 1 tugas inferensi yang gagal (`failed`), lalu amati pelepasan saldo koin dan status cooldown akun.
     3. Akses galeri karya di `/app/library` dan periksa navigasi paginasi server-side.
   - *Ekspektasi Kelulusan*:
     1. Tugas kedua ditolak dengan HTTP 409 (`B001` `JOB_IN_PROGRESS`).
     2. Pekerjaan gagal memicu pengembalian koin utuh (`releaseJob`) dan akun bebas dari jeda cooldown (`nextGenerateAt` tidak bertambah).
     3. Galeri media `/app/library` berfungsi normal sesuai ADR 0018, membuktikan isolasi total Studio AI dari perubahan deliverabilitas email.

---

### 6.4 Skenario Pengujian Domain Home & Telemetri (`guardian-home`)

1. **Skenario Positif (Happy Path — Deliverabilitas OTP & Email Support Bebas Flag Spam)**:
   - *Langkah*:
     1. Panggil fungsi `sendOtp("user@gmail.com", "882910")` via `createSmtpMailer`.
     2. Evaluasi properti HTML yang dihasilkan oleh `renderEmailLayout`:
        - Pastikan tidak ada atribut `font-size: 1px` atau `line-height: 1px`.
        - Pastikan tidak ada warna teks `color: #0d0f14` di dalam kontainer yang berada di atas background `#0d0f14` (rasio kontras identik).
     3. Panggil fungsi `sendSupportEmail` dengan data pengguna `{ displayName: "Budi Santoso", userEmail: "budi@gmail.com", category: "invoice", message: "Tolong cek invoice saya" }`.
     4. Periksa header opsi pengiriman email:
        - Header `from` bernilai `"Budi Santoso via SatuLabs" <noreply@satulabs.id>` (tidak mengandung karakter `@` pada bagian nama tampilan).
        - Header `replyTo` bernilai `"budi@gmail.com"`.
        - Header `subject` terformat rapi `[Bantuan: Pembayaran & Invoice] - budi@gmail.com`.
        - Header `messageId` valid berakhiran `@satulabs.id>`.
   - *Ekspektasi Kelulusan*: Seluruh email lolos evaluasi filter SpamAssassin lokal tanpa pemicu `HTML_FONT_LOW_CONTRAST`, `HTML_FONT_TINY`, maupun `FROM_NAME_HAS_EMAIL`.

2. **Skenario Negatif (Edge Case — Pengguna Tanpa Nama Tampilan & Karakter Berbahaya)**:
   - *Langkah*:
     1. Panggil `sendSupportEmail` untuk pengguna tanpa `displayName` (`displayName: undefined` atau `""`) dan email `budi.santoso@yahoo.com`.
     2. Panggil `sendSupportEmail` dengan data yang memuat karakter injeksi header atau script: `displayName: "Hacker\r\nBCC: victim@target.com"`, `userEmail: "hacker<test>@evil.com"`.
   - *Ekspektasi Kelulusan*:
     1. Untuk pengguna tanpa nama, Display Name pada header `From` menggunakan fallback aman yang bebas karakter `@` (contoh: `"budi.santoso via SatuLabs"` atau `"Bantuan Pelanggan via SatuLabs"`).
     2. Karakter carriage return (`\r`, `\n`) dan tanda kurung siku (`<`, `>`) dibersihkan secara mutlak oleh `sanitizeHeaderToken`, mencegah header injection.

3. **Skenario Regresi Journey Terkait (Observabilitas Telemetri & Non-Blocking Activity Log)**:
   - *Langkah*:
     1. Simulasikan kegagalan pengiriman email bantuan (misal server SMTP sengaja dibuat offline / port tidak terjangkau).
     2. Eksekusi alur pengiriman bantuan via service bantuan pengguna (`apps/api/src/auth/service.ts`).
     3. Periksa tabel `UserActivityLog` dan service telemetry (`apps/telemetry`).
   - *Ekspektasi Kelulusan*:
     1. Error ditangkap dengan rapi dan dicatat pada log telemetri dengan level error yang informatif.
     2. Pencatatan aktivitas `recordUserActivity` untuk event `SUPPORT_REQUEST_SENT` tidak memicu crash unhandled rejection pada aplikasi API.
     3. Halaman etalase publik (`/`, `/terms`, `/privacy`) tetap dapat diakses normal dengan status HTTP 200 tanpa degradasi performa.

---

### 6.5 Skenario Pengujian Domain Katalog Paket & Pembayaran (`guardian-order`)

1. **Skenario Positif (Happy Path — Pengiriman Bantuan Kategori `invoice` & OTP Bebas Spam)**:
   - *Langkah*:
     1. Login sebagai pelanggan, akses `/app/support`, pilih kategori `invoice`, masukkan pesan berisi rincian tagihan `INV-XXXXXXXX`, lalu kirim pengaduan.
     2. Minta kode OTP login/verifikasi via `POST /auth/otp`.
   - *Ekspektasi Kelulusan*:
     1. API `POST /customer/support` mengembalikan HTTP 200. Email bantuan sampai di inbox `support@satulabs.id` dengan header `From` bebas karakter `@` pada Display Name (lolos aturan `FROM_NAME_HAS_EMAIL`), `Reply-To` terisi email pelanggan yang valid, dan body email tidak memiliki font 1px/warna sama dengan background (lolos aturan `HTML_FONT_LOW_CONTRAST`).
     2. Email OTP terkirim melalui Hostinger SMTP port 465 dan mendarat di folder Inbox (bukan Spam) pada Yahoo Mail dan Gmail.

2. **Skenario Negatif (Edge Case / Sanitasi Header Email Tidak Wajar)**:
   - *Langkah*:
     1. Kirim pengaduan bantuan dari akun pengguna yang memiliki email dengan banyak tanda titik, tanda plus, atau karakter khusus (misal: `user.test+billing.order@domain.co.id`).
     2. Periksa output header `From:` dan `Reply-To:` yang diterima pada transporter.
   - *Ekspektasi Kelulusan*: Display Name pada header `From` terformat bersih tanpa karakter `@`, tanda kutip ganda RFC 5322 seimbang, dan `Reply-To` tetap memuat alamat email asli pelanggan tanpa merusak parser email client.

3. **Skenario Regresi Journey Terkait (Keutuhan Siklus Order & Pembayaran)**:
   - *Langkah*:
     1. Buka halaman `/checkout` dan `/app/order`, pilih paket koin, dan lakukan pembuatan invoice (`POST /api/invoices`).
     2. Lanjutkan inisiasi pembayaran online gateway (`POST /api/invoices/:id/pay`) atau unggah bukti transfer manual (`POST /api/invoices/:id/proof`).
     3. Kirimkan laporan bantuan `/app/support` untuk nomor invoice tersebut.
   - *Ekspektasi Kelulusan*:
     1. Seluruh endpoint katalog paket, inisiasi invoice, gateway Snap/DANA/Xendit/DOKU, dan upload bukti manual beroperasi normal tanpa ada perubahan kode atau error regresi.
     2. Status invoice tetap bergerak murni mengikuti alur pembayaran (`unpaid` -> `paid` atau `awaiting_review`), tanpa mutasi tidak sah dari pengiriman email bantuan.

---

### 6.6 Automated Verification Checks

1. **Uji Unit Mailer & Template Sanitization (`apps/api/src/mail/smtp.test.ts`)**:
   - Memastikan asersi pengujian lama yang memeriksa `font-size: 1px` dan Display Name lama diganti dengan asersi anti-spam baru.
   - Memastikan pengujian `tsx --test apps/api/src/mail/smtp.test.ts` berjalan 100% hijau (passed).
2. **Uji Validasi TypeScript Workspace**:
   - Memastikan pemeriksaan tipe `pnpm typecheck` bebas dari kesalahan tipe pada seluruh workspace.
3. **Uji Linting & Standar Kode**:
   - Memastikan `pnpm lint` lolos tanpa pelanggaran standar kode repositori.

---

## 7. Metadata Tiket & Pelabelan GitHub

- **GitHub Issue Title**: `fix(mail): resolve spam penalties via preheader styling cleanup, from display-name sanitization, and hostinger smtp 465 ssl alignment`
- **Labels**: `po`, `milestone:TASK-20261101-EMAIL-ANTISPAM-FIX`, `domain:auth`, `domain:billing`, `domain:generate`, `domain:home`, `domain:order`, `type:bugfix`, `type:refactor`
- **Milestone**: `TASK-20261101-EMAIL-ANTISPAM-FIX`
- **Assignee / Spesialis Terkait**:
  - `sdlc-sa` (Penyusunan Solusi Arsitektur, Kontrak Teknis, dan Penyelarasan Port Adapter)
  - `sdlc-be` (Implementasi Adapter `apps/api/src/mail/smtp.ts`, Penyesuaian Unit Test `smtp.test.ts`, dan Konfigurasi Environment)
  - `sdlc-qa` (Verifikasi Menyeluruh Skenario Pengujian 5 Guardian dan Eksekusi Automated Checks)
  - `sdlc-doc` (Pembaruan Dokumentasi dan Sinkronisasi Knowledge Vault)
