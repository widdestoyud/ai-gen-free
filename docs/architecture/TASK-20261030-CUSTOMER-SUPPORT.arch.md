---
doc_type: architecture
unit_id: TASK-20261030-CUSTOMER-SUPPORT
author: sdlc-sa
status: Approved Pre-Flight Architecture & Unit DAG
date: 2026-10-30
base_commit: eae82a680dc2fcff1df76836e1b11269878a8766
guardians:
  - guardian-home
  - guardian-auth
  - guardian-order
  - guardian-billing
  - guardian-generate
---

# Architecture & Unit DAG Specification: `TASK-20261030-CUSTOMER-SUPPORT`
**Halaman & Kanal Bantuan / Pengaduan Pelanggan Terautentikasi (`/app/support` & `POST /customer/support`)**

---

## 1. Ikhtisar Arsitektur & Tujuan Desain

### 1.1 Konteks & Tujuan Sistem
Unit `TASK-20261030-CUSTOMER-SUPPORT` menyediakan saluran pengaduan satu arah resmi di dalam area aplikasi terautentikasi (`/app/support`) yang terintegrasi langsung dengan layanan email operasional (`support@satulabs.id`) melalui `EmailPort` (`apps/api/src/mail/smtp.ts`).

Keputusan arsitektur utama yang dikunci pada rancangan ini:
1. **Identitas Sesi Server Mutlak (Anti-IDOR & Anti-Spoofing — ADR 0014)**: Formulir bantuan tidak menerima input alamat email manual dari klien. Backend mengekstrak `userId`, `email`, dan `displayName` secara mutlak dari sesi server terverifikasi (`userFromCookie(sessionTokenFromReq(req), "user", context)`). Segala field identitas (`email`, `userId`, `displayName`) yang disisipkan pada JSON body atau query string diabaikan sepenuhnya.
2. **Kepatuhan Deliverabilitas RFC 5322, SPF, DKIM, & DMARC Alignment**:
   - Header `From` menggunakan alamat envelope domain resmi SatuLabs: `"<email_pelanggan_tersanitasi> via SatuLabs" <noreply@satulabs.id>` (mengekstrak alamat `<...>` dari `process.env.SMTP_FROM ?? '"SatuLabs" <noreply@satulabs.id>'`).
   - Header `Reply-To` disetel ke `<email_pelanggan>` dari sesi server sehingga saat tim operasional membalas email di `support@satulabs.id`, balasan otomatis mengarah ke kotak masuk pelanggan.
   - Header `To` menggunakan `process.env.SUPPORT_EMAIL?.trim() || "support@satulabs.id"`.
3. **Isolasi Penuh Lintas Domain (Zero-Touch Financial, Order, & Generate Shield)**:
   - Halaman `/app/support` tidak memanggil endpoint daftar invoice (`GET /api/invoices`), mutasi ledger (`GET /api/wallet/ledger`), maupun daftar job (`GET /api/jobs` / `GET /api/library`). Pelanggan menuliskan sendiri Nomor Invoice (`INV-XXXXXXXX`) atau ID Job secara manual dipandu oleh *placeholder* dinamis.
   - Endpoint `POST /customer/support` **dilarang keras** membaca atau memutasi tabel `Wallet`, `LedgerEntry`, `Invoice`, maupun `Job`, serta tidak menyentuh antrean BullMQ `generate` atau `user.nextGenerateAt` (cooldown).
4. **Zero Schema Change pada Prisma**: Tidak ada tabel atau kolom baru pada `prisma/schema.prisma`. Pencatatan jejak pengiriman bantuan menggunakan tabel eksisting `UserActivityLog` (`action: "SUPPORT_REQUEST_SENT"`) secara *non-blocking* via `recordUserActivity`.

---

## 2. Diagram Arsitektur & Alur Interaksi Sistem

### 2.1 Diagram Alir Komponen End-to-End (Flowchart TD)

```mermaid
flowchart TD
    subgraph WebLayer["Lapisan Frontend Next.js (apps/web)"]
        SidebarMenu["AppWorkspace Sidebar Menu<br/>(apps/web/components/app-workspace.tsx)<br/>Di bawah menu Bahasa"]
        SupportPage["Route Entry: /app/support<br/>(apps/web/app/app/support/page.tsx)"]
        SupportView["Presentation: SupportPageView<br/>(apps/web/views/app/support/support-view.tsx)"]
        SupportHook["Controller Hook: useSupport()<br/>(apps/web/hooks/use-support.ts)"]
        BffRoute["BFF Proxy Route: POST /api/support<br/>(apps/web/app/api/support/route.ts)<br/>& apps/web/lib/api-mapping.ts"]
    end

    subgraph ApiLayer["Lapisan Backend Fastify (apps/api)"]
        AuthRoute["Route Handler: POST /customer/support<br/>(apps/api/src/routes/auth.ts)"]
        SessionGuard["Session & Binding Guard<br/>userFromCookie(token, 'user', context)<br/>(401 A006 jika tidak valid)"]
        PayloadValidator["Validator Payload JSON Body<br/>category in 5 enum & message 10..2000 chars<br/>(400 E002 sebelum Rate Limit)"]
        RateLimiter["Redis Atomic Rate Limiter<br/>enforceRateLimit('ratelimit:support:user:' + userId)<br/>5x / 30 menit (429 A008)"]
        SupportService["submitSupportRequest()<br/>(apps/api/src/auth/service.ts)"]
        ActivityLogger["Non-Blocking Telemetry<br/>recordUserActivity('SUPPORT_REQUEST_SENT')<br/>(apps/api/src/activity/service.ts)"]
    end

    subgraph CoreAndAdapter["Domain Port & Adapter (packages/core & apps/api/src/mail)"]
        EmailPortInterface["Port: EmailPort.sendSupportEmail()<br/>(packages/core/src/ports/email.ts)"]
        SmtpAdapter["Adapter: createSmtpMailer()<br/>(apps/api/src/mail/smtp.ts)<br/>HTML Escape + RFC 5322 + DKIM"]
        SupportInbox["Kotak Masuk Tim Dukungan<br/>(support@satulabs.id)"]
    end

    SidebarMenu -->|"Klik Bantuan & Pengaduan"| SupportPage
    SupportPage --> SupportView
    SupportView <-->|"State, Validasi, Placeholder Dinamis"| SupportHook
    SupportHook -->|"POST /api/support { category, message }"| BffRoute
    BffRoute -->|"Proxy + Cookie sid + Forward Headers"| AuthRoute
    AuthRoute --> SessionGuard
    SessionGuard -->|"Valid Session (user)"| PayloadValidator
    PayloadValidator -->|"Valid Payload"| RateLimiter
    RateLimiter -->|"Allowed (<= 5 / 30m)"| SupportService
    SupportService --> EmailPortInterface
    EmailPortInterface --> SmtpAdapter
    SmtpAdapter -->|"SMTPS (From: via SatuLabs, Reply-To: user.email)"| SupportInbox
    SupportService -.->|"Non-blocking log"| ActivityLogger
```

### 2.2 Diagram Urutan Pengiriman Bantuan Pelanggan (Sequence Diagram)

```mermaid
sequenceDiagram
    autonumber
    actor User as Pelanggan Terautentikasi
    participant UI as SupportPageView & useSupport
    participant BFF as Next.js BFF (/api/support)
    participant API as Fastify (POST /customer/support)
    participant Redis as Redis Rate Limiter
    participant SMTP as SmtpMailer (EmailPort)
    participant DB as PostgreSQL (UserActivityLog)

    User->>UI: Pilih kategori (invoice/billing/generate/account/other) & ketik pesan (10-2000 karakter)
    UI->>BFF: POST /api/support { category, message }
    BFF->>API: POST /customer/support (Cookie: sid, X-Forwarded-For, User-Agent)
    API->>API: userFromCookie(sid, "user", context)
    alt Sesi tidak ada / kedaluwarsa / dicabut / akun diblokir
        API-->>BFF: 401 Unauthorized { transaction_id, error: { code: "A006", message } }
        BFF-->>UI: 401 A006 (Redirect ke /)
    else Sesi Valid
        API->>API: Validasi body.category (5 enum) & body.message.trim() (10..2000 karakter)
        alt Payload tidak valid atau dikirim via query string dengan body kosong
            API-->>BFF: 400 Bad Request { transaction_id, error: { code: "E002", message } }
            BFF-->>UI: Tampilkan pesan error validasi (Kuota rate limit TIDAK berkurang)
        else Payload Valid
            API->>Redis: enforceRateLimit("ratelimit:support:user:" + user.id, RateLimitConfig.supportRequest)
            alt Percobaan ke-6 dalam 30 menit (1800 detik)
                Redis-->>API: { allowed: false, retryAfterSeconds }
                API-->>BFF: 429 Too Many Requests { transaction_id, error: { code: "A008", message } }
                BFF-->>UI: Tampilkan peringatan batas pengiriman 5x / 30 menit
            else Diizinkan (1..5 dalam 30 menit)
                Redis-->>API: { allowed: true }
                API->>SMTP: sendSupportEmail({ userId, userEmail, displayName, category, message })
                alt Kegagalan Koneksi / Pengiriman SMTP
                    SMTP-->>API: Throw Error
                    API-->>BFF: 503 Service Unavailable { transaction_id, error: { code: "A005", message } }
                    BFF-->>UI: Tampilkan error layanan email sedang tidak tersedia
                else Email Terkirim Sukses
                    SMTP-->>API: Void (Terkirim ke support@satulabs.id)
                    API->>DB: recordUserActivity({ userId, action: "SUPPORT_REQUEST_SENT", metadata }) (Non-blocking)
                    API-->>BFF: 200 OK { transaction_id, ok: true, message }
                    BFF-->>UI: Reset textarea & tampilkan konfirmasi sukses + transaction_id
                end
            end
        end
    end
```

---

## 3. Spesifikasi Port Domain, Konfigurasi Rate Limit, & Kode Respon (`packages/core`)

### 3.1 Kontrak `EmailPort` (`packages/core/src/ports/email.ts`)
Tambahkan konstanta daftar kategori topik bantuan kanonik, tipe `SupportCategory`, interface `SendSupportEmailParams`, dan metode pengiriman pada `EmailPort` (serta ekspor ulang dari `packages/core/src/index.ts`):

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
*Catatan Kompatibilitas*: `createSmtpMailer` di `apps/api/src/mail/smtp.ts` mengimplementasikan **kedua** nama metode `sendSupportEmail` dan `sendSupportRequest` (menunjuk ke fungsi implementasi yang sama) sehingga baik pemanggil yang memanggil `mailer.sendSupportEmail(...)` maupun `mailer.sendSupportRequest(...)` berfungsi 100% identik, dan penanda opsional `?` pada interface menjaga kompatibilitas mock unit test eksisting.

### 3.2 Konfigurasi Rate Limit (`packages/core/src/config/rate-limit.config.ts`)
Tambahkan aturan `supportRequest` (beserta alias `CUSTOMER_SUPPORT_REQUEST` yang merujuk ke aturan yang sama) pada objek `RateLimitConfig`:

```typescript
  /**
   * Pengiriman Tiket Bantuan / Pengaduan Pelanggan (POST /customer/support):
   * Maksimal 5 kali pengiriman dalam 30 menit (1800 detik) per userId.
   */
  supportRequest: {
    maxAttempts: 5,
    windowSeconds: 30 * 60, // 30 menit = 1800 detik
    lockoutSeconds: 30 * 60, // 30 menit = 1800 detik
    message:
      "Batas pengiriman pesan bantuan tercapai (maksimal 5x dalam 30 menit). Silakan coba lagi setelah 30 menit.",
  } satisfies RateLimitRule,

  CUSTOMER_SUPPORT_REQUEST: {
    maxAttempts: 5,
    windowSeconds: 30 * 60,
    lockoutSeconds: 30 * 60,
    message:
      "Batas pengiriman pesan bantuan tercapai (maksimal 5x dalam 30 menit). Silakan coba lagi setelah 30 menit.",
  } satisfies RateLimitRule,
```

### 3.3 Konfigurasi Respon Terpusat (`packages/core/src/config/responses.config.ts`)
Tambahkan definisi respon pada `AuthResponses`:
1. Pada `AuthResponses.errors`:
   ```typescript
   SUPPORT_INVALID_PAYLOAD: {
     code: "E002",
     status: 400,
     message: "Kategori bantuan tidak valid atau panjang pesan harus antara 10 hingga 2.000 karakter.",
   },
   ```
2. Pada `AuthResponses.success`:
   ```typescript
   SUPPORT_REQUEST_SENT: {
     status: 200,
     message: "Pesan bantuan Anda telah berhasil dikirim. Tim SatuLabs akan menindaklanjuti dan membalas langsung ke alamat email akun Anda.",
   },
   ```

---

## 4. Spesifikasi Adapter SMTP & Sanitasi Keamanan Email (`apps/api/src/mail/smtp.ts`)

### 4.1 Pemetaan Subjek Email Berdasarkan Kategori Topik
Di dalam `apps/api/src/mail/smtp.ts`, definisikan pemetaan label subjek kanonik untuk kelima `SupportCategory`:

| `category` | Label Topik Subjek | Format `Subject` Email ke `support@satulabs.id` |
|---|---|---|
| `invoice` | `Pembayaran & Invoice` | `[Bantuan: Pembayaran & Invoice] - ${sanitizedEmail}` |
| `billing` | `Tagihan & Billing` | `[Bantuan: Tagihan & Billing] - ${sanitizedEmail}` |
| `generate` | `Render & Pemotongan Saldo` | `[Bantuan: Render & Pemotongan Saldo] - ${sanitizedEmail}` |
| `account` | `Akun & Keamanan` | `[Bantuan: Akun & Keamanan] - ${sanitizedEmail}` |
| `other` | `Lainnya` | `[Bantuan: Lainnya] - ${sanitizedEmail}` |

### 4.2 Sanitasi Header RFC 5322 & Kepatuhan SPF/DKIM/DMARC
1. **Sanitasi Karakter Kontrol & Kutipan pada Header**:
   ```typescript
   export function sanitizeHeaderToken(value: string): string {
     return value.replace(/[\r\n"<>\\]/g, "").trim();
   }
   ```
2. **Ekstraksi Alamat Envelope `SMTP_FROM`**:
   - Ekstrak alamat email domain resmi dari `from` (`process.env.SMTP_FROM ?? '"SatuLabs" <noreply@satulabs.id>'`):
     ```typescript
     function extractEnvelopeAddress(rawFrom: string): string {
       const match = rawFrom.match(/<([^<>@\s]+@[^<>@\s]+)>/);
       if (match?.[1]) return match[1].trim();
       const trimmed = rawFrom.trim();
       if (/^[^<>@\s]+@[^<>@\s]+$/.test(trimmed)) return trimmed;
       return "noreply@satulabs.id";
     }
     ```
   - Konstruksi header `From` untuk email bantuan:
     ```typescript
     const cleanUserEmail = sanitizeHeaderToken(params.userEmail);
     const envelopeAddress = extractEnvelopeAddress(from);
     const supportFrom = `"${cleanUserEmail} via SatuLabs" <${envelopeAddress}>`;
     ```
3. **Header `To`, `Reply-To`, dan `Message-ID`**:
   - `to`: `process.env.SUPPORT_EMAIL?.trim() || "support@satulabs.id"`
   - `replyTo`: `cleanUserEmail`
   - `messageId`: `generateAuthMessageId("support")` (menghasilkan `<auth-support-${Date.now()}-${uuid}@satulabs.id>`).

### 4.3 Sanitasi HTML Entity Escaping (Anti-XSS / Anti-HTML Injection)
Seluruh nilai dinamis (`userId`, `userEmail`, `displayName`, `category`, `message`) **WAJIB** melewati fungsi `escapeHtml` sebelum disisipkan ke `contentHtml`:

```typescript
export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
```
Setelah `params.message` di-*escape* dengan `escapeHtml(params.message)`, karakter baris baru (`\r?\n`) dikonversi menjadi `<br>` di dalam kontainer pesan `<div style="white-space: pre-wrap; ...">${escapedMessageHtml}</div>`, dan dimasukkan ke dalam `renderEmailLayout({ title, preheader, contentHtml })` disertai alternatif plaintext (`text`) lengkap (`multipart/alternative`).

---

## 5. Spesifikasi Kontrak API Backend & Frontend BFF

### 5.1 Kontrak Endpoint Backend (`POST /customer/support`)
- **Lokasi Route**: `apps/api/src/routes/auth.ts` (di dalam `registerAuthRoutes(app, deps)`).
- **Lokasi Service**: `submitSupportRequest` di `apps/api/src/auth/service.ts`.
- **URL Rewrite**: Tambahkan pemetaan `if (m === "POST" && path === "/support") return "/customer/support";` pada `mapLegacyPath` di `apps/api/src/http-rewrite.ts`.
- **Autentikasi**: Wajib sesi pelanggan aktif (`userFromCookie(sessionTokenFromReq(req), "user", context)`).
- **Request Headers**: Cookie `sid=<session_token>` (atau header diteruskan oleh BFF Proxy beserta `user-agent` dan `x-forwarded-for`).
- **Request Body (JSON Only — ADR 0016)**:
  ```json
  {
    "category": "invoice",
    "message": "Invoice INV-594DDBBF sudah saya bayar melalui QRIS namun saldo Sparks belum bertambah."
  }
  ```
  *Aturan Keamanan*:
  - Parameter di query string (`?category=...&message=...`) **diabaikan / tidak dibaca** (ADR 0016).
  - Field tambahan di JSON body seperti `email`, `userId`, `displayName`, `amount`, `points`, `invoiceId` **diabaikan sepenuhnya** (ADR 0014).
  - Jangan meletakkan `required: ["category", "message"]` pada JSON schema Fastify level route agar request tanpa sesi (`unauthenticated`) yang mengirim body kosong `{}` selalu diperiksa oleh `userFromCookie` terlebih dahulu dan mengembalikan **HTTP 401 (`A006`)**, bukan HTTP 400.
- **Urutan Eksekusi Deterministik di Handler & Service**:
  1. **Verifikasi Sesi (`userFromCookie`)**: Jika `!session`, kembalikan HTTP `401` dengan `{ error: { code: "A006", message: AuthResponses.errors.UNAUTHENTICATED.message } }`.
  2. **Validasi Payload**:
     - Pastikan `typeof body.category === "string"` dan termasuk dalam `SUPPORT_CATEGORIES` (`"invoice" | "billing" | "generate" | "account" | "other"`).
     - Pastikan `typeof body.message === "string"`, lakukan `.trim()`, dan periksa `trimmedMessage.length >= 10 && trimmedMessage.length <= 2000`.
     - Jika tidak valid, lempar `new AppError(400, ErrorCodes.VALIDATION_ERROR, AuthResponses.errors.SUPPORT_INVALID_PAYLOAD.message)` (`HTTP 400`, kode `"E002"`). **Jangan panggil Redis rate limiter pada tahap ini** agar kesalahan ketik/validasi tidak memotong kuota rate limit pengguna.
  3. **Evaluasi Rate Limit Redis**:
     - Panggil `const rl = await enforceRateLimit(deps.redis, "ratelimit:support:user:" + session.user.id, RateLimitConfig.supportRequest)`.
     - Jika `!rl.allowed`, lempar `new AuthError(AuthResponses.errors.RATE_LIMITED.code, RateLimitConfig.supportRequest.message, 429)` (`HTTP 429`, kode `"A008"`).
  4. **Pengiriman Email via `EmailPort`**:
     - Panggil `mailer.sendSupportEmail` (atau `mailer.sendSupportRequest`) dengan `{ userId: session.user.id, userEmail: session.user.email, displayName: session.user.displayName, category, message: trimmedMessage, submittedAt: new Date() }`.
     - Jika terjadi exception pada transporter SMTP, tangkap dan lempar `new AuthError(AuthResponses.errors.EMAIL_UNAVAILABLE.code, AuthResponses.errors.EMAIL_UNAVAILABLE.message, 503)` (`HTTP 503`, kode `"A005"`).
  5. **Pencatatan Aktivitas Non-Blocking (`UserActivityLog`)**:
     - Panggil `await recordUserActivity({ userId: session.user.id, action: "SUPPORT_REQUEST_SENT", req: { ip: requestIp(req), headers: req.headers }, metadata: { category, messageLength: trimmedMessage.length } })`. Karena `recordUserActivity` membungkus operasi database di dalam `try / catch` internal yang tidak pernah melempar ulang error, kegagalan tulis ke `UserActivityLog` dijamin 100% *non-blocking* dan tetap mengembalikan HTTP 200.
  6. **Respons Sukses (`HTTP 200 OK`)**:
     ```json
     {
       "transaction_id": "tx-m2xyz-9a8b7c6d",
       "ok": true,
       "message": "Pesan bantuan Anda telah berhasil dikirim. Tim SatuLabs akan menindaklanjuti dan membalas langsung ke alamat email akun Anda."
     }
     ```

### 5.2 Matriks Kode Kegagalan (`Failure Codes`)

| HTTP Status | Kode Error | Konstanta Simbolik | Kondisi Pemicu |
|---|---|---|---|
| `400 Bad Request` | `E002` | `ErrorCodes.VALIDATION_ERROR` / `AuthResponses.errors.SUPPORT_INVALID_PAYLOAD` | `category` bukan salah satu dari 5 enum resmi, `message` bukan string, panjang `message.trim()` < 10 atau > 2.000 karakter, atau payload dikirim lewat query string dengan body kosong. Tidak memotong kuota rate limit. |
| `401 Unauthorized` | `A006` | `ErrorCodes.UNAUTHENTICATED` / `AuthResponses.errors.UNAUTHENTICATED` | Cookie sesi `sid` tidak ada, sesi kedaluwarsa, sesi dicabut karena login di perangkat kedua (*single session*), gagal verifikasi session binding, atau akun berstatus diblokir (`bannedAt != null`). |
| `429 Too Many Requests` | `A008` | `ErrorCodes.RATE_LIMITED` / `AuthResponses.errors.RATE_LIMITED` | Pengguna telah mengirim 5 pesan bantuan valid dalam jendela 30 menit (1.800 detik) terakhir. |
| `503 Service Unavailable` | `A005` | `ErrorCodes.EMAIL_UNAVAILABLE` / `AuthResponses.errors.EMAIL_UNAVAILABLE` | Koneksi ke server SMTP gagal atau pengiriman email melempar exception. |

### 5.3 Pemetaan BFF Frontend (`apps/web/lib/api-mapping.ts` & `apps/web/app/api/support/route.ts`)
1. Tambahkan entri pada `API_MAPPINGS` di `apps/web/lib/api-mapping.ts` (di bawah bagian `3. Profil Pelanggan`):
   ```typescript
   {
     FE: "/api/support",
     BE: "/customer/support",
     method: "POST",
     description: "Kirim pesan bantuan / pengaduan pelanggan terautentikasi ke support@satulabs.id",
   },
   {
     FE: "/api/customer/support",
     BE: "/customer/support",
     method: "POST",
     description: "Kirim pesan bantuan / pengaduan pelanggan terautentikasi (alias kanonik)",
   },
   ```
2. Buat route handler eksplisit di `apps/web/app/api/support/route.ts`:
   ```typescript
   import { NextRequest } from "next/server";
   import { proxyFastify } from "@/lib/bff-proxy";
   import { resolveBackendPath } from "@/lib/api-mapping";

   export const dynamic = "force-dynamic";
   export const runtime = "nodejs";

   export function POST(req: NextRequest) {
     return proxyFastify(req, resolveBackendPath("/api/support", "POST"), "user");
   }
   ```

---

## 6. Spesifikasi Arsitektur Frontend (`apps/web`)

Seluruh implementasi frontend wajib mematuhi **ADR 0011** (Mantine UI, dilarang keras `style={{ ... }}` inline), **ADR 0013** (Hook-as-Controller di `apps/web/hooks/`), **ADR 0016** (JSON body), dan **ADR 0017** (isolasi routing `app/` dan presentasi `views/`).

### 6.1 Custom Hook Controller (`apps/web/hooks/use-support.ts`)
Mengelola state dan aksi formulir bantuan:
- Membaca profil pelanggan aktif dari cache React Query `queryKeys.customerProfile()` (`/api/customer-profile`) untuk menampilkan alamat email tujuan balasan secara *read-only* di UI (sekadar tampilan informasi; backend tetap mengambil email mutlak dari sesi server).
- State:
  - `category`: `SupportCategory` (default: `"invoice"`).
  - `message`: `string` (default: `""`).
  - `submitting`: `boolean`.
  - `error`: `string | null`.
  - `successMessage`: `string | null`.
  - `transactionId`: `string | null`.
- Computed:
  - `trimmedLength`: `message.trim().length`.
  - `isValid`: `trimmedLength >= 10 && trimmedLength <= 2000`.
- Handler `handleSubmit()`:
  - Memvalidasi panjang pesan 10–2.000 karakter sebelum request.
  - Memanggil `requestJson<{ ok: boolean; message: string; transaction_id?: string }>("/api/support", { method: "POST", body: JSON.stringify({ category, message: message.trim() }) })`.
  - Jika sukses (`res.ok`): mengosongkan `message` (`""`), menyimpan `successMessage` dan `transactionId`, serta membersihkan `error`.
  - Jika gagal (`!res.ok`): menyimpan pesan error ke `error` dan `transactionId` (jika ada).

### 6.2 View Presentation (`apps/web/views/app/support/`)
1. `apps/web/views/app/support/support.module.css`:
   - Menyediakan class CSS Modules untuk kartu form, badge informasi akun/email, counter karakter, dan alert konfirmasi **tanpa satu pun inline style `style={{ ... }}`**.
2. `apps/web/views/app/support/support-view.tsx`:
   - Menggunakan `PageShell`, `ItemCard`, `ErrorAlert`, dan komponen Mantine (`Stack`, `Title`, `Text`, `Select`, `Textarea`, `Button`, `Group`, `Badge`, `Alert`).
   - Menggunakan `useI18n("support")` untuk mengambil teks judul, subjudul, label info balasan email, 5 opsi kategori (`categories.invoice`, `categories.billing`, `categories.generate`, `categories.account`, `categories.other`), serta *placeholder* dinamis (`placeholders[category]`).
   - Menampilkan informasi *read-only* bahwa balasan dari tim `support@satulabs.id` akan dikirimkan langsung ke alamat email akun pelanggan yang sedang login.
   - Menampilkan `Select` Kategori Topik dan `Textarea` Pesan (dengan batas `maxLength={2000}`, indikator jumlah karakter `{trimmedLength} / 2000`, dan tombol kirim).
   - Menampilkan konfirmasi sukses beserta kode referensi `transaction_id` setelah pengiriman berhasil.
3. `apps/web/views/app/support/index.ts`:
   - Mengekspor `SupportPageView` dari `./support-view`.

### 6.3 Route Entry (`apps/web/app/app/support/page.tsx`)
Berada di bawah layout terproteksi `apps/web/app/app/layout.tsx` (yang otomatis melakukan `redirect("/")` jika `!session?.user`):
```typescript
import type { Metadata } from "next";
import { SupportPageView } from "@/views/app/support";

export const metadata: Metadata = {
  title: "Bantuan & Pengaduan Pelanggan",
  description: "Pusat bantuan dan pengaduan resmi pelanggan SatuLabs.",
  robots: { index: false, follow: false },
};

export default function AppSupportPage() {
  return <SupportPageView />;
}
```

### 6.4 Titik Masuk Sidebar (`apps/web/components/app-workspace.tsx`)
Di dalam `Menu.Dropdown` pada `apps/web/components/app-workspace.tsx`:
- Tempatkan `Menu.Item` menuju `/app/support` **tepat setelah** blok kondisional `{langExpanded ? (...) : null}` selesai (setelah baris 281) dan **tepat sebelum** `<Menu.Divider ... />` tombol Keluar (baris 283).
- Gunakan komponen Mantine & CSS Module `className={classes.menuItem}` **tanpa menambahkan `style={{ ... }}` baru**:
  ```tsx
  {/* 4. Bantuan & Pengaduan */}
  <Menu.Item
    component={Link}
    href="/app/support"
    prefetch={true}
    leftSection={<AppIcon name="info" size={16} />}
    className={classes.menuItem}
    onClick={() => close()}
  >
    {t("support")}
  </Menu.Item>
  ```
- **Invariant Wajib**: Jangan menyentuh blok `useEffect` SSE `/api/invoices/events` (`apps/web/components/app-workspace.tsx:67-101`) maupun hook `useWallet()`.

### 6.5 Label & Filter Aktivitas Admin (`apps/web/lib/admin.ts` & `user-activity-table.tsx`)
1. Pada `ACTIVITY_LABELS` di `apps/web/lib/admin.ts`:
   ```typescript
   "SUPPORT_REQUEST_SENT": "Kirim Tiket Bantuan",
   "support.request_sent": "Kirim Tiket Bantuan",
   ```
2. Pada `apps/web/views/admin/users/components/user-activity-table.tsx`:
   - Tambahkan opsi pada `FILTER_ACTIONS`:
     `{ value: "SUPPORT_REQUEST_SENT", label: "Tiket Bantuan (SUPPORT_REQUEST_SENT)" }`
   - Pada `getActionBadgeColor(action: string)`:
     `if (action === "SUPPORT_REQUEST_SENT" || action.startsWith("support.")) return "cyan";`

### 6.6 Kamus Lokalisasi Dwibahasa (`id` & `en`)
Tambahkan key `"support"` pada objek `"nav"` dan objek tingkat atas `"support"` pada keempat file lokalisasi (`apps/web/messages/id.json`, `apps/web/messages/en.json`, `packages/core/src/i18n/locales/id.json`, dan `packages/core/src/i18n/locales/en.json`) tanpa menghapus atau mengubah key eksisting:

- **`nav.support`**:
  - `id`: `"Bantuan & Pengaduan"`
  - `en`: `"Help & Support"`
- **`support` (`id`)**:
  ```json
  "support": {
    "title": "Bantuan & Pengaduan Pelanggan",
    "subtitle": "Sampaikan kendala pembayaran, saldo Sparks, proses render AI, atau pertanyaan akun Anda. Tim kami akan membalas langsung ke email akun Anda.",
    "account_notice_label": "Balasan akan dikirim ke email akun Anda:",
    "account_notice_hint": "Anda tidak perlu mengetik alamat email. Identitas akun Anda terhubung secara otomatis dan aman.",
    "category_label": "Kategori Topik",
    "category_placeholder": "Pilih kategori topik bantuan",
    "categories": {
      "invoice": "Pembayaran & Invoice",
      "billing": "Tagihan & Saldo Sparks",
      "generate": "Render AI & Pemotongan Saldo",
      "account": "Akun & Keamanan",
      "other": "Pertanyaan & Masukan Lainnya"
    },
    "placeholders": {
      "invoice": "Tuliskan detail kendala pembayaran Anda dan sertakan Nomor Invoice secara manual (contoh: Invoice INV-594DDBBF sudah dibayar namun Sparks belum masuk)...",
      "billing": "Tuliskan detail kendala terkait saldo atau riwayat mutasi Sparks pada akun Anda...",
      "generate": "Tuliskan kendala proses render dan sertakan ID Job secara manual jika ada (contoh: Job ID cmt... gagal atau memotong Sparks tidak sesuai)...",
      "account": "Tuliskan kendala terkait akses akun, pengaturan profil, OTP, atau keamanan akun Anda...",
      "other": "Tuliskan pertanyaan, saran, atau kendala lain yang Anda alami di platform SatuLabs..."
    },
    "message_label": "Detail Pesan / Pengaduan",
    "message_hint": "Minimal 10 karakter, maksimal 2.000 karakter.",
    "char_count": "{count} / 2.000 karakter",
    "submit_btn": "Kirim Pesan Bantuan",
    "submitting_btn": "Mengirim...",
    "success_title": "Laporan Bantuan Terkirim",
    "success_body": "Pesan Anda telah diterima oleh tim dukungan SatuLabs. Kami akan meninjau laporan Anda dan mengirimkan balasan ke alamat email akun Anda.",
    "reference_id": "ID Referensi Transaksi",
    "validation_error": "Mohon pilih kategori yang valid dan tuliskan pesan antara 10 hingga 2.000 karakter."
  }
  ```
- **`support` (`en`)**:
  ```json
  "support": {
    "title": "Customer Help & Support",
    "subtitle": "Report payment issues, Sparks balance inquiries, AI render problems, or account questions. Our team will reply directly to your account email.",
    "account_notice_label": "Replies will be sent to your account email:",
    "account_notice_hint": "You do not need to type your email address. Your account identity is attached automatically and securely.",
    "category_label": "Topic Category",
    "category_placeholder": "Select a support topic category",
    "categories": {
      "invoice": "Payment & Invoice",
      "billing": "Billing & Sparks Balance",
      "generate": "AI Render & Balance Deduction",
      "account": "Account & Security",
      "other": "Other Inquiries & Feedback"
    },
    "placeholders": {
      "invoice": "Describe your payment issue in detail and include your Invoice Number manually (e.g., Invoice INV-594DDBBF has been paid but Sparks have not been credited)...",
      "billing": "Describe the issue regarding your Sparks balance or ledger history in detail...",
      "generate": "Describe your generation issue and include the Job ID manually if applicable (e.g., Job ID cmt... failed or deducted Sparks unexpectedly)...",
      "account": "Describe the issue regarding your account access, profile settings, OTP, or account security...",
      "other": "Write any questions, feedback, or other issues you experienced on the SatuLabs platform..."
    },
    "message_label": "Message / Issue Details",
    "message_hint": "Minimum 10 characters, maximum 2,000 characters.",
    "char_count": "{count} / 2,000 characters",
    "submit_btn": "Send Support Request",
    "submitting_btn": "Sending...",
    "success_title": "Support Request Sent",
    "success_body": "Your message has been received by the SatuLabs support team. We will review your report and reply directly to your account email address.",
    "reference_id": "Transaction Reference ID",
    "validation_error": "Please select a valid category and write a message between 10 and 2,000 characters."
  }
  ```

---

## 7. Evaluasi Dampak Skema Basis Data & Keputusan Arsitektur Terkunci (ADR)

1. **Zero Database Schema Change (`prisma/schema.prisma`)**:
   - Tidak ada penambahan model, kolom, relasi, maupun enum pada `prisma/schema.prisma`.
   - Jejak audit aktivitas pengiriman bantuan disimpan pada model eksisting `UserActivityLog` (`action: "SUPPORT_REQUEST_SENT"`, `metadata: { category, messageLength }`).
2. **Evaluasi ADR Terkunci (`docs/adr/`)**:
   - Tidak diperlukan ADR baru karena desain ini sepenuhnya mematuhi ADR yang telah dikunci:
     - **ADR 0011**: Komponen Mantine + CSS Modules tanpa inline style `style={{ ... }}`.
     - **ADR 0012**: Pengiriman email dikapsulasi di balik `EmailPort` (`packages/core/src/ports/email.ts`) dan adapter `createSmtpMailer` (`apps/api/src/mail/smtp.ts`) + variabel environment `SUPPORT_EMAIL`.
     - **ADR 0013**: Pemisahan controller hook (`apps/web/hooks/use-support.ts`) dan presentasi (`apps/web/views/app/support/`).
     - **ADR 0014**: Pencegahan mutlak IDOR dengan mengambil identitas pengirim dari sesi server (`session.user.id` & `session.user.email`), serta konfigurasi terpusat di `rate-limit.config.ts` dan `responses.config.ts`.
     - **ADR 0016**: Seluruh payload aksi dikirim via JSON body pada `POST /api/support` -> `POST /customer/support`.
     - **ADR 0017**: Isolasi `apps/web/app/app/support/page.tsx` -> `apps/web/views/app/support/` dan pendaftaran eksplisit di `apps/web/lib/api-mapping.ts`.
     - **ADR 0018**: Tidak ada client-side slicing/fetching daftar referensi di halaman support.

---

## 8. Dekomposisi Unit DAG (Work Breakdown Structure & File Boundaries)

### 8.1 Urutan Ketergantungan Eksekusi (Unit DAG)

```mermaid
flowchart LR
    UnitBE["Unit 1: sdlc-be<br/>Port EmailPort, RateLimitConfig,<br/>SmtpMailer, POST /customer/support,<br/>Unit Tests BE"]
    UnitFE["Unit 2: sdlc-fe<br/>API Mapping, BFF Route, useSupport,<br/>SupportPageView, Sidebar AppWorkspace,<br/>Admin Activity Label, i18n"]
    UnitQA["Unit 3: sdlc-qa<br/>Verifikasi Fail-Closed Seluruh<br/>Skenario 5 Guardian Briefs"]
    UnitDOC["Unit 4: sdlc-doc<br/>Sinkronisasi 00-MOC.md,<br/>Postman & Vault Pengetahuan"]

    UnitBE --> UnitFE
    UnitFE --> UnitQA
    UnitQA --> UnitDOC
```

### 8.2 Batasan File per Spesialis (`Allowed Paths` & `Forbidden Paths`)

| Peran Spesialis | Allowed Paths (Boleh Dibaca / Ditulis / Diedit) | Forbidden Paths (Dilarang Keras Disentuh) |
|---|---|---|
| **`sdlc-be`** (Backend Developer) | - `packages/core/src/ports/email.ts`<br/>- `packages/core/src/config/rate-limit.config.ts`<br/>- `packages/core/src/config/responses.config.ts`<br/>- `packages/core/src/index.ts`<br/>- `packages/core/src/i18n/locales/id.json`<br/>- `packages/core/src/i18n/locales/en.json`<br/>- `apps/api/src/mail/smtp.ts`<br/>- `apps/api/src/mail/smtp.test.ts`<br/>- `apps/api/src/auth/service.ts`<br/>- `apps/api/src/routes/auth.ts`<br/>- `apps/api/src/http-rewrite.ts`<br/>- `apps/api/src/auth/support.test.ts` *(unit/integration test baru)*<br/>- `.env.example` | - `apps/web/**`<br/>- `packages/wallet/**`<br/>- `packages/providers-*/**`<br/>- `apps/worker/**`<br/>- `prisma/schema.prisma`<br/>- `docs/adr/**` |
| **`sdlc-fe`** (Frontend Developer) | - `apps/web/lib/api-mapping.ts`<br/>- `apps/web/app/api/support/route.ts`<br/>- `apps/web/app/app/support/page.tsx`<br/>- `apps/web/views/app/support/index.ts`<br/>- `apps/web/views/app/support/support-view.tsx`<br/>- `apps/web/views/app/support/support.module.css`<br/>- `apps/web/hooks/use-support.ts`<br/>- `apps/web/components/app-workspace.tsx`<br/>- `apps/web/lib/admin.ts`<br/>- `apps/web/views/admin/users/components/user-activity-table.tsx`<br/>- `apps/web/messages/id.json`<br/>- `apps/web/messages/en.json` | - `apps/api/**`<br/>- `apps/worker/**`<br/>- `packages/**`<br/>- `prisma/**`<br/>- `docs/**` |
| **`sdlc-qa`** (Quality Assurance) | - `docs/qa/TASK-20261030-CUSTOMER-SUPPORT.qa-report.md`<br/>- File pengujian khusus bila diperlukan oleh QA | - Kode produksi di `apps/**`, `packages/**`, `prisma/**`, `docs/adr/**` |
| **`sdlc-doc`** (Documentation & Vault) | - `docs/knowledge/00-MOC.md`<br/>- `docs/knowledge/01-home/**`<br/>- `docs/knowledge/02-auth/**`<br/>- `docs/knowledge/03-order/**`<br/>- `docs/knowledge/04-billing/**`<br/>- `docs/knowledge/05-generate-library/**`<br/>- `postman/ai-gen-free.postman_collection.json`<br/>- `postman/local.postman_environment.json` | - `apps/**`<br/>- `packages/**`<br/>- `prisma/**`<br/>- `docs/adr/**` |

---

## 9. Catatan Pembaruan Matriks Kepemilikan (`docs/knowledge/00-MOC.md`)

Pada fase penutupan oleh `sdlc-doc`, wajib ditambahkan baris berikut ke dalam `docs/knowledge/00-MOC.md`:

### 9.1 Penambahan pada Tabel `Matriks Kepemilikan Halaman`
| Route | Entry | View | Owner | Konsumen |
|---|---|---|---|---|
| `/app/support` | `apps/web/app/app/support/page.tsx` | SupportPageView (`@/views/app/support`) | auth | home, order, billing, generate |

### 9.2 Penambahan pada Tabel `Matriks Kepemilikan Endpoint`
| Method | FE path | BE path | Owner | Konsumen |
|---|---|---|---|---|
| POST | `/api/support` | `/customer/support` | auth | home, order, billing, generate |
| POST | `/api/customer/support` | `/customer/support` | auth | home, order, billing, generate |
