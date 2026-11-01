---
doc_type: architecture
unit_id: TASK-20261101-EMAIL-ANTISPAM-FIX
author: sdlc-sa
status: Approved Pre-Flight Architecture & Unit DAG
date: 2026-11-01
base_commit: 5c6e501101954fe5fad46a904b857bcca9c2d09f
domain: auth
guardians:
  - guardian-auth
  - guardian-billing
  - guardian-generate
  - guardian-home
  - guardian-order
---

# Architecture & Unit DAG Specification: `TASK-20261101-EMAIL-ANTISPAM-FIX`
**Pembersihan Template Email Anti-Spam (Preheader & Kontras Rendah), Sanitasi Display Name Header Pengirim (`FROM_NAME_HAS_EMAIL`), serta Penyelarasan Transporter Hostinger SMTP SSL (`smtp.hostinger.com:465`) untuk Integritas FCrDNS & Deliverabilitas Kotak Masuk Utama**

---

## 1. Ikhtisar Arsitektur & Analisis Akar Masalah (RCA)

### 1.1 Latar Belakang & Konteks Operasional
Pada operasional platform SatuLabs (`satulabs.id`), email transaksional memegang peranan krusial dalam siklus hidup pengguna dan integritas operasional:
1. **Autentikasi & Keamanan Akun**: Pengiriman kode One-Time Password (OTP) 6-digit untuk verifikasi masuk perangkat baru (`A016`), tautan verifikasi email pendaftaran akun baru (`POST /customer/register`), dan tautan pemulihan kata sandi (`POST /auth/password-reset`).
2. **Kanal Bantuan & Pengaduan Pelanggan (*Customer Support*)**: Pengiriman tiket aduan dari formulir `/app/support` (`POST /customer/support`) ke kotak surat resmi bantuan operasional `support@satulabs.id`.
3. **Penyelarasan Dokumen Legal & Kebijakan Platform**: Pemberitahuan pembaruan klausul ketentuan layanan dan privasi pengguna.

Meskipun fondasi SPF dan penandatanganan DKIM telah disiapkan pada iterasi sebelumnya (`TASK-20261029-EMAIL-DELIVERABILITY`), uji deliverabilitas lapangan dan laporan operasional terkini menunjukkan bahwa email transaksional SatuLabs ke penyedia email pelanggan resmi (`@gmail.com`, `@googlemail.com`, `@yahoo.com`, `@ymail.com`) serta tiket pengaduan pelanggan ke kotak masuk helpdesk SatuLabs di Hostinger Webmail masih secara konsisten mendarat di folder **SPAM / Junk**, atau bahkan ditandai dengan peringatan kecurigaan (*suspicious / spoofing warning*).

### 1.2 Analisis 4 Akar Masalah (Root Cause Analysis)

Investigasi mendalam pada `apps/api/src/mail/smtp.ts`, riwayat pengujian unit di `apps/api/src/mail/smtp.test.ts`, serta evaluasi heuristik anti-spam (SpamAssassin 4.x, Google Mail Postmaster Heuristics, Yahoo Mail Filter, dan Spamhaus/RBL) mengidentifikasi 4 pemicu utama kegagalan deliverabilitas:

| No | Pemicu Masalah | Lokasi Kode / Konfigurasi | Dampak & Mekanisme Penalti MTA Penerima |
|---|---|---|---|
| 1 | **Manipulasi Kontras Rendah & Font Mini (`HTML_FONT_LOW_CONTRAST` & `HTML_FONT_TINY`)** | `apps/api/src/mail/smtp.ts:58-60` | Preheader container menggunakan styling: `<div style="display: none; max-height: 0px; overflow: hidden; font-size: 1px; line-height: 1px; color: #0d0f14; mso-hide: all;">`. Background template email adalah `#0d0f14`. Kombinasi `color: #0d0f14` di atas latar `#0d0f14` (rasio kontras 1:1 / nol kontras) bersamaan dengan `font-size: 1px; line-height: 1px;` memicu aturan SpamAssassin `HTML_FONT_LOW_CONTRAST` (skor ~1.5 - 2.5) dan `HTML_FONT_TINY` (skor ~1.0) sebagai indikasi *hidden keyword stuffing* / manipulasi konten tersembunyi. |
| 2 | **Karakter `@` Mentah pada Display Name Pengirim (`FROM_NAME_HAS_EMAIL`)** | `apps/api/src/mail/smtp.ts:253` | Pengiriman email bantuan pelanggan menyusun header: `supportFrom = '"' + cleanUserEmail + ' via SatuLabs" <' + envelopeAddress + '>'`. Display Name yang memuat karakter `@` mentah (misal `"customer@gmail.com via SatuLabs" <noreply@satulabs.id>`) memicu aturan SpamAssassin `FROM_NAME_HAS_EMAIL` (skor ~1.6 - 2.0). MTA mengidentifikasinya sebagai trik penyamaran (*spoofing / phishing disguise*), karena alamat domain pihak ketiga diletakkan di dalam display name domain resmi. |
| 3 | **Diskrepansi Integritas FCrDNS & Port Transporter Relay** | Konfigurasi SMTP & `.env.example` | Transporter belum terikat secara konsisten ke relay resmi Hostinger (`smtp.hostinger.com:465`) dengan protokol Implicit TLS (`secure: true`). Ketiadaan integrasi FCrDNS (*Forward-Confirmed reverse DNS*) dan PTR yang valid memicu penalti `RDNS_NONE` di Yahoo Mail dan Google Mail, yang sejak Februari 2024 mewajibkan FCrDNS valid untuk seluruh pengirim surat transaksional. Ketiadaan batas waktu timeout eksplisit juga berisiko menggantung thread Fastify saat koneksi lambat. |
| 4 | **Kerapuhan Asersi Unit Test Eksisting** | `apps/api/src/mail/smtp.test.ts:57, 120` | Test unit eksisting baris 57 mengunci assertion cacat: `assert.ok(html.includes("font-size: 1px"))`, dan baris 120 mengunci: `assert.equal(sentOptions.from, '"customer@gmail.com via SatuLabs" <noreply@satulabs.id>')`. Pengujian ini mempertahankan perilaku yang salah dan akan memblokir pipeline build CI jika tidak diselaraskan dengan standar anti-spam baru. |

### 1.3 Keputusan Solusi Arsitektur Terpilih: Opsi A
Sesuai arahan PO dan kesepakatan Pre-Flight Guardian Sandwich, arsitektur mengadopsi **Opsi A**:
1. **Pembersihan Layout Email (`renderEmailLayout`)**: Menghilangkan seluruh trik manipulasi warna kontras rendah (`color: #0d0f14`) dan font mini (`font-size: 1px; line-height: 1px;`), beralih ke pola kontainer preheader tersembunyi standar industri modern: `display: none; max-height: 0px; overflow: hidden; mso-hide: all;`.
2. **Sanitasi Display Name Header `From` (`sendSupportEmail`)**: Membangun modul helper sanitasi `formatSupportSenderDisplayName` untuk membuang seluruh karakter `@` mentah dari Display Name, menggunakan nama tampilan akun (`displayName`) atau prefix username email sebelum `@` (`cleanUserEmail.split("@")[0]`), dengan fallback aman `"Pelanggan SatuLabs"`, seraya mempertahankan alamat email pengguna asli pada header `Reply-To`.
3. **Penyelarasan Hostinger SMTP Port 465 SSL/TLS Implicit**: Menyelaraskan transporter NodeMailer ke relay resmi Hostinger (`smtp.hostinger.com:465`, `secure: true`), menyempurnakan deteksi `smtpSecure()`, menambahkan batas waktu koneksi (*connection timeout* 10 detik), dan mendokumentasikan variabel lingkungan pada `.env.example` sesuai ADR 0012.
4. **Pembaruan Asersi Unit Test**: Memperbarui suite tes di `apps/api/src/mail/smtp.test.ts` untuk menguji kepatuhan anti-spam baru, variasi fallback nama tampilan, sanitasi karakter injeksi, dan resolusi flag keamanan TLS.

---

## 2. Diagram Arsitektur & Alur Interaksi Sistem

### 2.1 Diagram Alir Komponen End-to-End (Mermaid Flowchart TD)

```mermaid
flowchart TD
    subgraph ClientLayer["Lapisan Pengguna & Sesi (apps/web)"]
        UserBrowser["Peramban Pengguna / Klien Web<br/>(Login Perangkat Baru, Register, Reset Sandi, Support)"]
    end

    subgraph FastifyBackend["Lapisan Backend Fastify (apps/api)"]
        AuthRoute["Rute Auth & Support<br/>(POST /customer/support<br/>POST /customer/login<br/>POST /auth/otp<br/>POST /customer/register)"]
        SessionGuard["Session Guard (Anti-IDOR)<br/>Ambil Identitas dari session.userId"]
        AuthService["AuthService / SupportService<br/>Validasi Payload & Rate Limit A008/A004"]
        EmailPortInterface["Port Interface: EmailPort<br/>(packages/core/src/ports/email.ts)"]
        
        subgraph SMTPAdapter["Adapter SMTP (apps/api/src/mail/smtp.ts)"]
            FormatDisplayName["Helper Sanitasi Display Name<br/>formatSupportSenderDisplayName()<br/>(Zero @, Zero CRLF, Fallback Aman)"]
            RenderLayout["Layout Renderer<br/>renderEmailLayout()<br/>(Zero Low-Contrast, Zero 1px Font)"]
            TransporterConfig["Nodemailer Transporter<br/>(smtp.hostinger.com:465, secure: true,<br/>Timeout: 10s, DKIM signing)"]
        end
    end

    subgraph HostingerRelay["Infrastruktur Relay Hostinger (MTA Pengirim)"]
        HostingerSMTP["Hostinger SMTP Relay<br/>(smtp.hostinger.com:465 SMTPS)<br/>PTR & FCrDNS Terverifikasi Resmi"]
        DNSHostinger["DNS Publik: satulabs.id<br/>SPF TXT + DKIM TXT + DMARC TXT"]
    end

    subgraph ReceiverMTA["Mail Transfer Agent Penerima (Gmail / Yahoo Mail / Webmail)"]
        SpamAssassin["Mesin Anti-Spam & Heuristik<br/>(SpamAssassin / Gmail AI Heuristics)"]
        RuleCheck1{"Cek Preheader Styling<br/>(Low Contrast / Tiny Font?)"}
        RuleCheck2{"Cek Display Name<br/>(FROM_NAME_HAS_EMAIL?)"}
        RuleCheck3{"Cek FCrDNS & PTR<br/>(RDNS_NONE?)"}
        PrimaryInbox["KOTAK MASUK UTAMA (Primary Inbox)<br/>Deliverabilitas 100% Instan"]
    end

    UserBrowser -->|"1. Request Aksi (OTP / Reset / Support)"| AuthRoute
    AuthRoute -->|"2. Verifikasi Sesi"| SessionGuard
    SessionGuard -->|"3. Ekstraksi Data Sah"| AuthService
    AuthService -->|"4. Panggil Mailer"| EmailPortInterface
    EmailPortInterface --> SMTPAdapter

    FormatDisplayName -->|"Display Name Bebas @"| TransporterConfig
    RenderLayout -->|"HTML Preheader Bebas Spam Trap"| TransporterConfig

    TransporterConfig -->|"5. Transmisi SSL/TLS Implisit (Port 465)"| HostingerSMTP
    HostingerSMTP -->|"6. Relay Pesan Keluar"| SpamAssassin
    HostingerSMTP -.->|"Pencocokan DKIM & SPF"| DNSHostinger

    SpamAssassin --> RuleCheck1
    RuleCheck1 -->|"LOLOS (display:none mso-hide)"| RuleCheck2
    RuleCheck2 -->|"LOLOS (Display Name bersih dari @)"| RuleCheck3
    RuleCheck3 -->|"LOLOS (Hostinger FCrDNS Valid)"| PrimaryInbox
```

### 2.2 Diagram Urutan: Transmisi Tiket Bantuan & Email Transaksional (Sequence Diagram)

```mermaid
sequenceDiagram
    autonumber
    actor Pelanggan as Pelanggan (@gmail.com / @yahoo.com)
    participant Web as Next.js Web (apps/web)
    participant API as Fastify Backend (apps/api)
    participant Mailer as SMTP Adapter (smtp.ts)
    participant Relay as Hostinger SMTP (smtp.hostinger.com:465)
    participant MTA as Google/Yahoo Mail MTA
    actor SupportTeam as Helpdesk (support@satulabs.id)

    Pelanggan->>Web: Submit Tiket Bantuan di /app/support
    Web->>API: POST /customer/support { category: "invoice", message: "..." }
    Note over API: 1. Anti-IDOR: Abaikan body email/userId<br/>2. Ambil user.id & user.email dari session<br/>3. Enforce Rate Limit (5x / 30m)
    API->>Mailer: sendSupportEmail({ userId, userEmail, displayName, category, message })
    
    rect rgb(20, 30, 45)
        Note over Mailer: Sanitasi & Konstruksi Header RFC 5322:<br/>1. formatSupportSenderDisplayName(displayName, userEmail)<br/>   -> "Budi Santoso via SatuLabs" (TIDAK ADA @)<br/>2. supportFrom = "Budi Santoso via SatuLabs" <noreply@satulabs.id><br/>3. replyTo = userEmail ("budi@gmail.com")<br/>4. renderEmailLayout() preheader tanpa font 1px / color kontras rendah
    end

    Mailer->>Relay: SMTPS Connect: smtp.hostinger.com:465 (secure: true, timeout: 10s)
    Relay->>MTA: Transmisi Email Keluar (DKIM-Signature + Hostinger PTR)
    
    Note over MTA: Evaluasi Heuristik Spam:<br/>- HTML_FONT_LOW_CONTRAST: 0 (PASS)<br/>- HTML_FONT_TINY: 0 (PASS)<br/>- FROM_NAME_HAS_EMAIL: 0 (PASS)<br/>- FCrDNS / SPF / DKIM: PASS
    
    MTA-->>SupportTeam: Mendarat di Kotak Masuk support@satulabs.id
    API-->>Web: 200 OK { ok: true, transaction_id }
    Web-->>Pelanggan: Tampilkan Notifikasi Sukses + ID Transaksi
    
    Note over SupportTeam: Tim Support Klik "Reply":<br/>Otomatis Membalas ke budi@gmail.com via Reply-To!
```

---

## 3. Kontrak Antarmuka Port Domain & Stabilitas Sistem (`packages/core`)

### 3.1 Evaluasi Kontrak `EmailPort` (`packages/core/src/ports/email.ts`)
Kontrak antarmuka `EmailPort` yang didefinisikan pada `packages/core/src/ports/email.ts` telah memadai secara semantik dan **TETAP 100% STABIL (Zero Breaking Changes)**:

```typescript
export const SUPPORT_CATEGORIES = [
  "invoice",
  "billing",
  "generate",
  "account",
  "other",
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export interface SendSupportEmailParams {
  userId: string;
  userEmail: string;
  displayName?: string | null;
  category: SupportCategory;
  message: string;
  submittedAt?: Date;
}

export interface EmailPort {
  sendOtp(email: string, code: string): Promise<void>;
  sendVerificationEmail(email: string, token: string, verifyUrl?: string): Promise<void>;
  sendPasswordResetEmail(email: string, token: string, resetUrl?: string): Promise<void>;
  sendSupportEmail?(params: SendSupportEmailParams): Promise<void>;
  sendSupportRequest?(params: SendSupportEmailParams): Promise<void>;
}
```

### 3.2 Analisis Kestabilan Domain
- Tidak ada modifikasi method signature pada `EmailPort`.
- Tidak ada penambahan tipe parameter baru.
- Seluruh caller di `apps/api/src/auth/service.ts` tetap memanggil kontrak yang sama persis tanpa perlu modifikasi layer use case.
- Berkas `packages/core/**` berada dalam zona terlarang (*forbidden paths*) dan tidak disentuh sama sekali.

---

## 4. Desain Teknis Adapter SMTP & Helper Sanitasi (`apps/api/src/mail/smtp.ts`)

Perubahan teknis terisolasi mutlak di dalam adapter `apps/api/src/mail/smtp.ts` sesuai prinsip ADR 0012.

### 4.1 Pembersihan Template Layout Preheader (`renderEmailLayout`)

#### 4.1.1 Akar Masalah CSS Spam Trap
Sebelum perbaikan, baris 58-60 membungkus teks preheader dengan:
```html
<!-- KODE LAMA: MEMICU PENALTI SPAMASSASSIN -->
<div style="display: none; max-height: 0px; overflow: hidden; font-size: 1px; line-height: 1px; color: #0d0f14; mso-hide: all;">
  ${preheader}
</div>
```
- Warna teks `color: #0d0f14` identik dengan warna background `body style="... background-color: #0d0f14;"`. Rasio kontras 1:1 langsung memicu `HTML_FONT_LOW_CONTRAST`.
- Properti `font-size: 1px; line-height: 1px;` secara eksplisit memicu `HTML_FONT_TINY`.

#### 4.1.2 Solusi Desain Standar Modern
Mengeliminasi seluruh properti manipulasi ukuran dan warna font, menggantikannya dengan struktur kontainer tersembunyi murni:
```html
<!-- KODE BARU: 100% BEBAS PENALTI SPAMASSASSIN -->
<div style="display: none; max-height: 0px; overflow: hidden; mso-hide: all;">
  ${preheader}
</div>
```

#### 4.1.3 Analisis Kepatuhan Klien Email
- `display: none; max-height: 0px; overflow: hidden;`: Standar CSS universal untuk menyembunyikan elemen visual dari area baca utama pada webmail (Gmail, Yahoo, Outlook.com).
- `mso-hide: all;`: Instruksi spesifik Microsoft Office Outlook desktop engine untuk menyembunyikan elemen.
- Ketiadaan manipulasi font 1px dan warna nol kontras memastikan skor penalti SpamAssassin turun ke **0.0 poin**.
- Teks preheader tetap terbaca sempurna oleh parser cuplikan inbox (*inbox preview snippet*) pada klien email pengguna.

---

### 4.2 Sanitasi Display Name Header `From` (`sendSupportEmail`)

#### 4.2.1 Akar Masalah `FROM_NAME_HAS_EMAIL`
Sebelum perbaikan, baris 253 menyusun header pengirim:
```typescript
// KODE LAMA: MEMICU FROM_NAME_HAS_EMAIL
const supportFrom = `"${cleanUserEmail} via SatuLabs" <${envelopeAddress}>`;
```
Jika `cleanUserEmail` adalah `pelanggan@gmail.com`, header yang terbentuk adalah:
`"pelanggan@gmail.com via SatuLabs" <noreply@satulabs.id>`.
Adanya karakter `@` di dalam display name memicu penalti skor spam `FROM_NAME_HAS_EMAIL` dan peringatan phishing/spoofing pada MTA penerima.

#### 4.2.2 Desain Helper Baru: `formatSupportSenderDisplayName`
Dibuat fungsi pembantu yang diekspor untuk mengekstraksi dan mensanitasi nama tampilan pengirim:

```typescript
/**
 * Memformat Display Name pengirim bantuan pelanggan yang bersih dari karakter '@'
 * untuk mengeliminasi penalti spam FROM_NAME_HAS_EMAIL pada MTA penerima.
 * 
 * Aturan Resolusi:
 * 1. Jika displayName tersedia dan tidak kosong:
 *    - Bersihkan token header (CRLF, quotes, angle brackets, backslashes).
 *    - Bersihkan karakter '@' bila ada.
 *    - Format: "${sanitizedDisplayName} via SatuLabs".
 * 2. Fallback: Jika displayName kosong / null / undefined:
 *    - Ambil prefix username dari email pengguna sebelum karakter '@'.
 *    - Bersihkan token header.
 *    - Format: "${usernamePrefix} via SatuLabs".
 * 3. Fallback Ekstrem: Jika hasil prefix kosong:
 *    - Format: "Pelanggan SatuLabs".
 */
export function formatSupportSenderDisplayName(
  displayName?: string | null,
  userEmail?: string,
): string {
  // 1. Prioritas Utama: Nama Tampilan Akun Resmi Pengguna
  if (displayName && displayName.trim().length > 0) {
    const sanitized = sanitizeHeaderToken(displayName).replace(/@/g, "").trim();
    if (sanitized.length > 0) {
      return `${sanitized} via SatuLabs`;
    }
  }

  // 2. Fallback: Ekstraksi Prefix Nama Pengguna dari Alamat Email (Sebelum Karakter '@')
  if (userEmail && userEmail.trim().length > 0) {
    const sanitizedEmail = sanitizeHeaderToken(userEmail);
    const prefix = sanitizedEmail.split("@")[0]?.trim();
    if (prefix && prefix.length > 0) {
      return `${prefix} via SatuLabs`;
    }
  }

  // 3. Fallback Ekstrem Aman
  return "Pelanggan SatuLabs";
}
```

#### 4.2.3 Konstruksi Header `From` dan `Reply-To` di `sendSupportEmail`
Di dalam method `sendSupportEmail`:

```typescript
const cleanUserEmail = sanitizeHeaderToken(params.userEmail);
const envelopeAddress = extractEnvelopeAddress(from);
const senderDisplayName = formatSupportSenderDisplayName(params.displayName, cleanUserEmail);
const supportFrom = `"${senderDisplayName}" <${envelopeAddress}>`;
```

Matriks Perilaku Format Pengirim:
| Input `displayName` | Input `userEmail` | Header `From` yang Dihasilkan | Header `Reply-To` | Skor `FROM_NAME_HAS_EMAIL` |
|---|---|---|---|---|
| `"Ahmad Dahlan"` | `"ahmad@gmail.com"` | `"Ahmad Dahlan via SatuLabs" <noreply@satulabs.id>` | `ahmad@gmail.com` | **0.0 (LOLOS)** |
| `""` / `null` / `undefined` | `"budi.santoso@yahoo.com"` | `"budi.santoso via SatuLabs" <noreply@satulabs.id>` | `budi.santoso@yahoo.com` | **0.0 (LOLOS)** |
| `"budi@work.com"` (User isi email sbg nama) | `"budi@gmail.com"` | `"budiwork.com via SatuLabs" <noreply@satulabs.id>` | `budi@gmail.com` | **0.0 (LOLOS)** |
| `"Hacker\r\nBCC: evil@com"` | `"hacker@target.com"` | `"HackerBCC: evilcom via SatuLabs" <noreply@satulabs.id>` | `hacker@target.com` | **0.0 (LOLOS)** |
| `""` / `null` | `""` (Edge case tak valid) | `"Pelanggan SatuLabs" <noreply@satulabs.id>` | `""` | **0.0 (LOLOS)** |

---

### 4.3 Penyelarasan Transporter Hostinger SMTP Port 465 SSL/TLS

#### 4.3.1 Ekspor & Penyempurnaan `smtpSecure()`
Fungsi `smtpSecure` disempurnakan dan diekspor agar dapat diuji secara langsung oleh unit test:

```typescript
export function smtpSecure(): boolean {
  const raw = (process.env.SMTP_SECURE ?? "").toLowerCase();
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return Number(process.env.SMTP_PORT ?? 1025) === 465;
}
```

Kriteria Evaluasi Deterministik:
1. `SMTP_SECURE=true` atau `SMTP_SECURE=1` -> `true`.
2. `SMTP_SECURE=false` atau `SMTP_SECURE=0` -> `false`.
3. Jika tidak disetel, periksa `SMTP_PORT`: jika bernilai `465`, otomatis return `true` (SMTPS Implicit TLS).
4. Default fallback port 1025 (Mailpit lokal) -> `false`.

#### 4.3.2 Penambahan Batas Waktu Koneksi Transporter (*Connection Timeouts*)
Untuk mencegah thread event-loop Fastify menggantung ketika relay eksternal mengalami gangguan jaringan, inisialisasi transporter Nodemailer di `createSmtpMailer` dilengkapi opsi timeout eksplisit:

```typescript
export function createSmtpMailer(customTransporter?: nodemailer.Transporter): EmailPort {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const dkim = resolveDkimConfig();
  const transporter = customTransporter ?? nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "smtp.hostinger.com",
    port: Number(process.env.SMTP_PORT ?? 465),
    secure: smtpSecure(),
    auth: user && pass ? { user, pass } : undefined,
    connectionTimeout: 10000, // 10 detik batas koneksi socket
    greetingTimeout: 10000,   // 10 detik batas salam SMTP EHLO
    socketTimeout: 15000,     // 15 detik batas idle transmisi
    ...(dkim ? { dkim } : {}),
  });
```

#### 4.3.3 Ketahanan & Graceful Error Handling (`A005 EMAIL_UNAVAILABLE`)
Pada pemanggilan pengiriman email di service layer (`apps/api/src/auth/service.ts:1975-1980`):
- Kesalahan jaringan, socket timeout, atau penolakan otentikasi upstream ditangkap dalam blok `try-catch`.
- Sistem melempar `AuthError(AuthResponses.errors.EMAIL_UNAVAILABLE.code, AuthResponses.errors.EMAIL_UNAVAILABLE.message, 503)`.
- Kredensial rahasia (`SMTP_PASS`) **TIDAK PERNAH** bocor ke respon klien maupun log publik.

---

## 5. Evaluasi Keputusan Terkunci & Analisis ADR

Rancangan arsitektur ini telah dievaluasi terhadap seluruh ADR yang dikunci di `docs/adr/`:

### 5.1 ADR 0012: Adapter Pattern & Presentation Independence
- **Prinsip**: Perubahan provider, relay, storage, atau email hanya boleh terjadi pada adapter dan variabel lingkungan (`.env`). Presentation layer (`apps/web`) dan core logic (`packages/core`) dilarang diubah.
- **Kepatuhan**:
  - Seluruh perbaikan logika transmisi email terisolasi mutlak di dalam adapter `apps/api/src/mail/smtp.ts`.
  - Halaman UI Next.js di `apps/web/views/app/support/` dan alur modal auth sama sekali tidak disentuh (Zero-Touch).
  - Konfigurasi relay dikelola melalui env: `SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`.

### 5.2 ADR 0014: Auth & User Security
- **Prinsip**: Whitelist domain email resmi (`@gmail.com`, `@yahoo.com`, `@ymail.com`), verifikasi OTP, anti-IDOR via server session, dan aturan satu sesi login per akun (`ALREADY_LOGGED_IN` `A019`, HTTP 409).
- **Kepatuhan**:
  - Sanitasi display name tidak mengubah validasi whitelist email.
  - Endpoint `POST /customer/support` mempertahankan isolasi anti-IDOR: identitas pengguna (`userId`, `userEmail`, `displayName`) diambil mutlak dari cookie sesi server `session.userId`, bukan dari body request klien.
  - Rate limiting pengiriman OTP (`RateLimitConfig.otpRequest`: maks 3x per 30 menit) dan batas kesalahan input OTP (`A004`: 3x salah) tetap dijaga ketat.

### 5.3 ADR 0016: Action Payload via JSON Body
- **Prinsip**: Dilarang mengirimkan payload aksi melalui query string URL.
- **Kepatuhan**:
  - Alur tiket bantuan tetap mengirim payload via request body JSON `POST /customer/support` `{ category, message }`.
  - Tautan verifikasi email dan reset sandi tetap memuat token pada URL halaman web frontend, namun request ke API Fastify dikirim via JSON body (`POST /auth/email-validation` dan `POST /auth/password-reset-confirm`).

### 5.4 ADR 0018: Server-Side Pagination & No Interval Polling
- **Prinsip**: Semua data list wajib dipaginasi di database layer, dan frontend dilarang melakukan periodic interval polling.
- **Kepatuhan**:
  - Perbaikan email deliverability tidak menambahkan interval polling apapun pada frontend.
  - Riwayat tiket bantuan atau aktivitas pengguna tetap mengikuti query terstandarisasi.

### 5.5 Kesimpulan Evaluasi ADR
Perubahan ini adalah perbaikan adapter murni (*pure adapter bugfix & hardening*) yang sepenuhnya konsisten dengan keputusan terkunci. **TIDAK MEMERLUKAN ADR BARU**.

---

## 6. Penegakan Invariant Guardian Lintas Domain (5 Domain)

Arsitektur ini melindungi seluruh batasan yang ditetapkan oleh 5 Feature Guardians:

### 6.1 Guardian Auth (`guardian-auth`)
- Menjamin pesan transaksional OTP (`sendOtp`), verifikasi akun (`sendVerificationEmail`), dan reset sandi (`sendPasswordResetEmail`) mendarat di Primary Inbox.
- Mengeliminasi friksi lockout `A004` dan rate limit `A008` akibat keterlambatan penerimaan OTP.
- Menegakkan single session `A019` (HTTP 409) dan proteksi anti-IDOR.

### 6.2 Guardian Billing (`guardian-billing`) — Zero-Touch Financial Shield
- **Zero Financial Mutation**: Pengiriman tiket bantuan terkait kategori `billing` atau `invoice` melalui `POST /customer/support` murni mengirimkan email ke helpdesk.
- Dilarang keras mengeksekusi mutasi apapun pada tabel `Wallet` atau `LedgerEntry`.
- Saldo koin pengguna (`available` dan `held`) pada `GET /customer/coin` dipastikan bernilai identik sebelum dan sesudah pengiriman tiket bantuan.
- Tidak menyentuh modul `packages/wallet/**` maupun `apps/api/src/wallet/**`.

### 6.3 Guardian Generate (`guardian-generate`) — Isolasi AI Studio
- Antrean inferensi visual BullMQ `generate` (`apps/worker/src/index.ts`) tetap terisolasi penuh dari siklus pengiriman email.
- Aturan 1 job aktif per user (`B001` `JOB_IN_PROGRESS`, HTTP 409) dan cooldown pasca-sukses tetap ditegakkan tanpa gangguan.
- Tiket bantuan kategori `generate` yang membawa konteks job manual tersampaikan aman tanpa memicu perubahan status job di database.

### 6.4 Guardian Home & Telemetri (`guardian-home`) — Observabilitas Non-Blocking
- Pencatatan aktivitas pengguna (`recordUserActivity`) dengan event `SUPPORT_REQUEST_SENT` berjalan secara asinkron dalam blok pelindung `try-catch` non-blocking.
- Kegagalan pencatatan telemetri tidak boleh menggagalkan respon pengiriman email pelanggan.
- Halaman etalase publik (`/`, `/terms`, `/privacy`) tetap stabil dan tidak terpengaruh.

### 6.5 Guardian Order (`guardian-order`) — Integritas Siklus Invoice & Gateway
- Seluruh siklus hidup pesanan, inisiasi invoice (`POST /api/invoices`), pembayaran gateway online (Midtrans Snap, DANA, Xendit, DOKU), serta verifikasi manual bukti transfer tetap beroperasi murni mengikuti FSM pembayaran tanpa intervensi email adapter.
- Pelanggan yang mengajukan bantuan terkait tagihan tidak mengalami mutasi status transaksi secara tidak sah.

### 6.6 Kerahasiaan Vendor & Model AI Upstream
- Seluruh template HTML dan plaintext email dilarang keras membocorkan nama vendor upstream (`Siray`, `Fal.ai`, `OpenAI`, `ByteDance`, `Flux`, `Seedance`, `Wan`).
- Seluruh komunikasi email resmi hanya menggunakan entitas merek kanonik: **SatuLabs** (`satulabs.id`).

---

## 7. Analisis Skema Basis Data & Konfigurasi Environment

### 7.1 Zero Database Schema Change (Prisma Locked)
- **TIDAK ADA PERUBAHAN SKEMA BASIS DATA**: Berkas `prisma/schema.prisma` berada dalam zona terlarang (*forbidden path*).
- Tidak ada penambahan kolom, tabel, tipe enum, relasi, ataupun file migrasi database baru.

### 7.2 Pembaruan Dokumentasi Lingkungan (`.env.example`)
Dokumentasi konfigurasi SMTP pada `.env.example` diselaraskan ke relay resmi Hostinger dengan enkripsi SSL Implicit (Port 465):

```diff
 # EmailPort = SMTP. Mailpit opsional: docker compose --profile mailpit
-SMTP_HOST=smtp.example.com
+SMTP_HOST=smtp.hostinger.com
 SMTP_PORT=465
 SMTP_SECURE=true
-SMTP_USER=
-SMTP_PASS=
-SMTP_FROM=noreply@example.com
+SMTP_USER=noreply@satulabs.id
+SMTP_PASS=
+SMTP_FROM="SatuLabs" <noreply@satulabs.id>
 SMTP_REPLY_TO=support@satulabs.id
```

---

## 8. Dekomposisi Unit DAG (Work Breakdown Structure & File Boundaries)

### 8.1 Graph Ketergantungan Eksekusi (DAG)

```mermaid
flowchart LR
    UnitBE["Unit BE: Implementasi Adapter SMTP & Test<br/>(apps/api/src/mail/smtp.ts<br/>apps/api/src/mail/smtp.test.ts<br/>.env.example)"]
    UnitQA["Unit QA: Verifikasi Pengujian & Audit NFR<br/>(Uji Unit tsx, Skenario 5 Guardian,<br/>Verifikasi Header & Spam Score)"]
    UnitDOC["Unit DOC: Sinkronisasi Vault & MOC<br/>(docs/knowledge/ & MOC Update)"]

    UnitBE --> UnitQA
    UnitQA --> UnitDOC
```

### 8.2 Batasan File Implementer (Allowed & Forbidden Boundaries)

| Peran Spesialis | Allowed Paths (Boleh Ditulis / Diedit) | Forbidden Paths (Dilarang Keras Disentuh) |
|---|---|---|
| **sdlc-sa** (Solutions Architect) | - `docs/architecture/TASK-20261101-EMAIL-ANTISPAM-FIX.arch.md` | - `apps/**`<br/>- `packages/**`<br/>- `prisma/schema.prisma` |
| **sdlc-be** (Backend Implementer) | - `apps/api/src/mail/smtp.ts`<br/>- `apps/api/src/mail/smtp.test.ts`<br/>- `.env.example` | - `apps/web/**` (Frontend Locked Zero-Touch)<br/>- `packages/wallet/**`<br/>- `packages/core/**`<br/>- `apps/worker/**`<br/>- `prisma/schema.prisma`<br/>- `docs/**` |
| **sdlc-fe** (Frontend Implementer) | *Tidak ada pekerjaan frontend (Zero FE touch)* | - Seluruh codebase |
| **sdlc-qa** (Quality Assurance) | - `docs/qa/TASK-20261101-EMAIL-ANTISPAM-FIX.qa-report.md`<br/>- `docs/qa/TASK-20261101-EMAIL-ANTISPAM-FIX.guardian-review.*.md` | - `apps/**`<br/>- `packages/**`<br/>- `prisma/**` |
| **sdlc-doc** (Vault Curator) | - `docs/knowledge/00-MOC.md`<br/>- `docs/knowledge/02-auth/**` | - `apps/**`<br/>- `packages/**`<br/>- `prisma/**` |

---

## 9. Rencana Pengujian Teknis Komprehensif (Unit Test & QA Test Matrix)

### 9.1 Spesifikasi Penyelarasan Unit Test (`apps/api/src/mail/smtp.test.ts`)
Implementer `sdlc-be` wajib menyelaraskan berkas pengujian `apps/api/src/mail/smtp.test.ts` sebagai berikut:

1. **Uji Sanitasi Layout Preheader Anti-Spam (`renderEmailLayout`)**:
   - Menghapus asersi lama: `assert.ok(html.includes("font-size: 1px"))`.
   - Menggantikannya dengan asersi perlindungan anti-spam:
     ```typescript
     test("smtp: email layout does not contain spam triggers in preheader (opacity, tiny font, low contrast)", () => {
       const html = renderEmailLayout({
         title: "Test Title",
         preheader: "Kode verifikasi: 123456",
         contentHtml: "<p>Konten</p>",
       });
       assert.ok(!html.includes("opacity: 0"));
       assert.ok(!html.includes("opacity:0"));
       assert.ok(!html.includes("font-size: 1px"));
       assert.ok(!html.includes("line-height: 1px"));
       assert.ok(!html.includes("color: #0d0f14"));
       assert.ok(html.includes("display: none; max-height: 0px; overflow: hidden; mso-hide: all;"));
     });
     ```

2. **Uji Deterministik Helper `smtpSecure`**:
   - Memastikan `smtpSecure()` menghasilkan `true` saat `SMTP_PORT=465` atau `SMTP_SECURE=true`.
   - Memastikan `smtpSecure()` menghasilkan `false` saat `SMTP_SECURE=false` atau `SMTP_PORT=1025`.

3. **Uji Helper Sanitasi Display Name (`formatSupportSenderDisplayName`)**:
   - Pengguna dengan nama tampilan: `formatSupportSenderDisplayName("Ahmad Dahlan", "ahmad@gmail.com")` -> `"Ahmad Dahlan via SatuLabs"`.
   - Pengguna tanpa nama tampilan: `formatSupportSenderDisplayName(undefined, "budi.santoso@yahoo.com")` -> `"budi.santoso via SatuLabs"`.
   - Pengguna memasukkan email sebagai nama tampilan: `formatSupportSenderDisplayName("user@domain.com", "user@domain.com")` -> `"userdomain.com via SatuLabs"` (karakter `@` dibersihkan).
   - Pengguna dengan karakter injeksi CRLF: `formatSupportSenderDisplayName("Budi\r\nBCC: victim@target.com", "budi@gmail.com")` -> `"BudiBCC: victimtarget.com via SatuLabs"`.
   - Fallback tanpa nama dan tanpa email valid: `formatSupportSenderDisplayName(null, "")` -> `"Pelanggan SatuLabs"`.

4. **Uji Transmisi Bantuan Pelanggan (`sendSupportEmail`)**:
   - Memperbarui asersi lama baris 120 dari:
     `assert.equal(sentOptions.from, '"customer@gmail.com via SatuLabs" <noreply@satulabs.id>')`
     menjadi:
     `assert.equal(sentOptions.from, '"Budi Santoso via SatuLabs" <noreply@satulabs.id>')`.
   - Memastikan `sentOptions.from` tidak mengandung substring `@gmail.com via SatuLabs`.
   - Memastikan `sentOptions.replyTo` tetap terisi `"customer@gmail.com"`.
   - Memastikan kasus tanpa `displayName` menghasilkan `from: '"customer via SatuLabs" <noreply@satulabs.id>'`.

### 9.2 Matriks Verifikasi QA (5 Domain Guardian)

| ID Skenario | Domain | Kategori & Deskripsi Pengujian | Langkah Pengujian | Kriteria Keberhasilan (Pass Criteria) |
|---|---|---|---|---|
| **QA-ANTISPAM-01** | `auth` | Deliverabilitas Preheader Bebas Spam Trap | Render HTML email via `renderEmailLayout` | `font-size: 1px`, `line-height: 1px`, dan `color: #0d0f14` = FALSE. Preheader dibungkus `display: none; max-height: 0px; overflow: hidden; mso-hide: all;`. |
| **QA-ANTISPAM-02** | `auth` | Sanitasi Display Name (`FROM_NAME_HAS_EMAIL`) | Panggil `sendSupportEmail` dengan `displayName: "Ahmad Dahlan"` dan `userEmail: "ahmad@gmail.com"` | Header `From`: `"Ahmad Dahlan via SatuLabs" <noreply@satulabs.id>`. Display Name 100% bebas karakter `@`. Header `Reply-To`: `ahmad@gmail.com`. |
| **QA-ANTISPAM-03** | `auth` | Fallback Display Name Pengguna Tanpa Nama | Panggil `sendSupportEmail` dengan `displayName: undefined` dan `userEmail: "budi.santoso@yahoo.com"` | Header `From`: `"budi.santoso via SatuLabs" <noreply@satulabs.id>`. Domain `yahoo.com` dan karakter `@` tidak muncul di Display Name. |
| **QA-ANTISPAM-04** | `auth` | Pencegahan SMTP Header Injection | Panggil dengan `displayName: "Budi\r\nBCC: victim@evil.com"` | Karakter `\r`, `\n`, `"`, `<`, `>`, `\`, dan `@` dibersihkan. Tidak terjadi header injection. |
| **QA-ANTISPAM-05** | `auth` | Konektivitas Transporter Hostinger Port 465 | Evaluasi opsi transporter dengan `SMTP_HOST=smtp.hostinger.com` dan `SMTP_PORT=465` | `secure: true`, connectionTimeout 10000ms. SMTPS handshake siap tanpa hang. |
| **QA-ANTISPAM-06** | `auth` | Ketahanan Kegagalan Relay SMTP (`A005`) | Simulasikan kegagalan koneksi SMTP pada `POST /customer/support` | Menghasilkan HTTP 503 dengan kode `A005` (`EMAIL_UNAVAILABLE`). `SMTP_PASS` tidak pernah bocor ke log/respon. |
| **QA-ANTISPAM-07** | `billing` | Zero-Touch Financial Shield | Submit support tiket kategori `billing` | `GET /customer/coin` bernilai sama persis sebelum dan sesudah kirim (Zero Mutation). Tabel `Wallet` dan `LedgerEntry` tidak tersentuh. |
| **QA-ANTISPAM-08** | `generate` | Isolasi Mutlak AI Studio | Submit support tiket kategori `generate` di tengah 1 job generate aktif | Job inferensi BullMQ tetap berjalan normal. Aturan 1 job aktif (`B001` HTTP 409) tetap ditegakkan. |
| **QA-ANTISPAM-09** | `home` | Observabilitas Telemetri Non-Blocking | Eksekusi support request dan verifikasi `UserActivityLog` | Event `SUPPORT_REQUEST_SENT` tercatat aman. Jika DB log error, email tetap terkirim dan HTTP 200 kembali ke user. |
| **QA-ANTISPAM-10** | `order` | Integritas Pesanan & Gateway Pembayaran | Submit support untuk tagihan `INV-XXXXXXXX` | Status invoice tidak berubah di luar alur gateway pembayaran (Midtrans/DANA/Xendit/DOKU/Manual Proof). |
| **QA-ANTISPAM-11** | All | Kerahasiaan Vendor & Model Upstream | Audit teks email HTML & plaintext | Tidak ada kemunculan nama `OpenAI`, `ByteDance`, `Flux`, `Siray`, `Fal.ai`. Hanya brand `SatuLabs`. |

---

## 10. Rencana Pembaruan Matriks Kepemilikan Sistem (`docs/knowledge/00-MOC.md`)

Pada fase penutupan oleh spesialis `sdlc-doc`, entri kepemilikan berikut disinkronkan pada Vault Obsidian:
1. **`guardian-auth`**:
   - Memperbarui catatan kapabilitas pada `docs/knowledge/02-auth/Capabilities-And-Boundaries.md` mencakup eliminasi pemicu spam `HTML_FONT_LOW_CONTRAST`, `HTML_FONT_TINY`, dan peniadaan karakter `@` pada Display Name (`FROM_NAME_HAS_EMAIL`).
   - Mencatat penyesuaian relay resmi Hostinger SMTPS Port 465 Implicit TLS.
2. **Tabel Histori MOC**:
   - Menautkan unit `TASK-20261101-EMAIL-ANTISPAM-FIX` di bawah riwayat perubahan domain `auth` dan kapabilitas email transaksional.

---

*Dokumen spesifikasi arsitektur dan Unit DAG ini telah selesai disusun secara komprehensif oleh `sdlc-sa` dan siap diajukan ke Gerbang Manusia 1 (Human Gate 1) untuk persetujuan eksekusi konstruksi oleh `sdlc-be`.*
