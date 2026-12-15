---
feature: home
guardian: guardian-home
doc_type: journey
source_commit: 5c6e501
updated: 2026-11-01
tags: [guardian/home, doc/journey]
---

# Alur Perjalanan Pengguna (Journey Flow): Home & Telemetry

Dokumen ini mendefinisikan seluruh alur perjalanan (*journey flow*) pengguna dan sistem yang menjadi tanggung jawab guardian-home, termasuk titik serah terima (*hand-off*) ke guardian fitur lainnya.

---

## Journey 1: Pengunjung Beranda `/` → CTA → Modal Masuk (Serah Terima ke `guardian-auth`)

Alur ketika pengunjung publik mengakses beranda satulabs.id, mengeksplorasi materi showcase dan fitur, lalu menekan tombol "Masuk" atau "Mulai Berkreasi" untuk membuka modal autentikasi tanpa perpindahan halaman URL.

### Diagram Alur Interaksi (Journey 1)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengunjung Publik
  participant Page as Page SSR (apps/web/app/page.tsx)
  participant View as LandingPageView (apps/web/views/landing)
  participant Hook as useLandingPage (apps/web/hooks)
  participant Modal as LoginModal (apps/web/views/landing/components)
  participant AuthGuard as guardian-auth (useLogin & Auth BFF)

  User->>Page: Akses GET /
  Page->>Page: auth() & loadCustomerProfile()
  alt User Sudah Login
    Page-->>User: 307 Redirect ke /app/generate
  else Pengunjung Publik (Non-Login)
    Page->>View: Render LandingPageView dengan data packages
    View-->>User: Tampilkan Hero, Showcase, Fitur, Pricing
  end

  User->>View: Klik tombol "Masuk" / "Mulai Berkreasi"
  View->>Hook: handleOpenLogin() / handleStartCreation()
  Hook->>AuthGuard: login.openLogin() (via useLogin)
  Hook-->>Modal: Set opened = true (declarative Mantine modal)
  Modal-->>User: Modal Masuk / Registrasi tampil di atas layar
  Note over User,AuthGuard: Serah terima penuh ke guardian-auth untuk submit kredensial & OTP. Email OTP mendarat langsung di Inbox utama akun @gmail.com dan @yahoo.com tanpa penalti SpamAssassin.
```

### Tabel Rantai Telusur Langkah (Journey 1)

| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |
|---|---|---|---|---|---|---|
| 1. Request Halaman Beranda | `/` (`apps/web/app/page.tsx:15-27`) | - | `GET /api/user/profile` | `/customer/profile` | `apps/web/lib/server-api.ts:93-115` | `prisma.user` (`prisma/schema.prisma:15-40`) |
| 2. Pemuatan Paket Publik | `/` (`apps/web/app/page.tsx:24`) | - | `GET /api/catalog/topup` | `/customer/packages` | `apps/web/lib/server-api.ts:164-175` | `prisma.pricingPackage` (`prisma/schema.prisma:297-314`) |
| 3. Rendering Landing View | `LandingPageView` (`apps/web/views/landing/landing-view.tsx:25-77`) | `useLandingPage` (`apps/web/hooks/use-landing-page.ts:8-38`) | - | - | - | - |
| 4. Klik CTA Tombol Masuk | `LandingHeader` (`apps/web/views/landing/components/landing-header.tsx:42-74`) | `useLandingPage` (`apps/web/hooks/use-landing-page.ts:51-54`) | - | - | - | State `login.loginOpened` |
| 5. Buka Modal Masuk | `LoginModal` (`apps/web/views/landing/components/login-modal.tsx:1-120`) | `useLogin` (`apps/web/hooks/use-login.ts:31-70`) | - | - | - | Mantine Modal Component |
| 6. Serah Terima Autentikasi | `LoginModal` (`apps/web/views/landing/landing-view.tsx:81-97`) | `useLogin` (`apps/web/hooks/use-login.ts:71-120`) | `POST /api/user/login` | `/customer/login` | `apps/api/src/auth/service.ts:590-640` | `guardian-auth` |

---

## Journey 2: Pengunjung `/pricing` → Pilih Paket → Serah Terima ke `guardian-order`

Alur saat pengguna mengakses rute `/pricing` atau menavigasi ke bagian daftar harga di landing page, membandingkan paket koin yang tersedia, lalu memilih paket untuk diarahkan ke alur checkout pesanan.

### Diagram Alur Interaksi (Journey 2)

```mermaid
flowchart TD
  A[Pengunjung buka /pricing] --> B[Redirect 307 ke /#pricing di apps/web/app/pricing/page.tsx]
  B --> C[Page / memuat loadPublicPackages di server-api.ts]
  C --> D[Render LandingPricing di apps/web/views/landing/components/landing-pricing.tsx]
  D --> E[Pengunjung klik 'Pilih Paket' pada PackageCard]
  E --> F[Trigger onSelectPlan di apps/web/views/landing/landing-view.tsx]
  F --> G[router.push /checkout?packageId=planId]
  G --> H[Serah Terima ke guardian-order di apps/web/app/checkout/page.tsx]
```

### Tabel Rantai Telusur Langkah (Journey 2)

| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |
|---|---|---|---|---|---|---|
| 1. Akses Rute Pricing | `/pricing` (`apps/web/app/pricing/page.tsx:10-12`) | - | - | - | Next.js Server Redirect | Redirect ke `/#pricing` |
| 2. Pemuatan Paket SSR | `/` (`apps/web/app/page.tsx:24`) | - | `GET /api/catalog/topup` | `/customer/packages` | `apps/web/lib/server-api.ts:164-175` | `prisma.pricingPackage` (`prisma/schema.prisma:297-314`) |
| 3. Tampilan Grid Paket | `LandingPricing` (`apps/web/views/landing/components/landing-pricing.tsx:15-74`) | `useLandingPage` (`apps/web/hooks/use-landing-page.ts:13-18`) | - | - | Mantine Grid & PackageCard | In-memory list packages |
| 4. Pemilihan Paket Pengguna | `LandingPricing` (`apps/web/views/landing/components/landing-pricing.tsx:60-65`) | - | - | - | Callback `onSelect(plan.id)` | `planId` |
| 5. Navigasi ke Checkout | `LandingPageView` (`apps/web/views/landing/landing-view.tsx:70-72`) | `useRouter` (`next/navigation`) | - | - | Client Navigation | URL `/checkout?packageId=...` |
| 6. Serah Terima Pesanan | `/checkout` (`apps/web/app/checkout/page.tsx:1-24`) | `useCheckout` | `POST /api/invoices` | `/invoices` | `apps/api/src/wallet/service.ts:100-150` | `guardian-order` |

---

## Journey 3: Event Aktivitas/Log → Telemetry & Sync → Tampilan Admin Audit / Activities

Alur asinkron pencatatan aktivitas pengguna non-blocking di seluruh sistem backend, pengumpulan file log dan metrik Redis ke dalam sistem observabilitas Telemetry, serta penelusuran audit pada panel admin.

### Diagram Alur Interaksi (Journey 3)

```mermaid
sequenceDiagram
  autonumber
  participant App as Layanan Core (API / Auth / Jobs / Wallet)
  participant ActSvc as Activity Service (apps/api/src/activity/service.ts)
  participant DB as Database Postgres (prisma/schema.prisma)
  participant LogSync as Telemetry Sync (apps/telemetry/src/log-sync.ts)
  participant TelemetryAPI as Telemetry API (apps/telemetry/src/index.ts)
  participant AdminAudit as Admin Audit View (apps/web/views/admin/audit)

  App->>ActSvc: recordUserActivity(userId, action, req, clientInfo)
  Note over ActSvc: Non-blocking try-catch (tidak pernah melempar exception ke pemanggil)
  ActSvc->>DB: prisma.userActivityLog.create()
  
  par Background Observability Sync
    LogSync->>LogSync: startLogWatcher() & syncLogFiles()
    LogSync->>DB: prisma.systemLog.createMany()
  and Telemetry Query
    AdminAudit->>TelemetryAPI: GET /api/logs / GET /api/stats
    TelemetryAPI->>DB: prisma.systemLog.findMany()
    TelemetryAPI-->>AdminAudit: JSON { logs, total, stats }
  end

  AdminAudit->>DB: GET /api/admin/audit -> prisma.auditLog.findMany()
  DB-->>AdminAudit: JSON { items: AuditLog[], pagination }
  AdminAudit-->>AdminAudit: Render Jejak Audit Aktivitas (AdminAuditList)
```

### Tabel Rantai Telusur Langkah (Journey 3)

| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |
|---|---|---|---|---|---|---|
| 1. Pencatatan Aksi User | Backend Services (`apps/api/src/`) | - | - | Dipicu internal controller | `recordUserActivity` (`apps/api/src/activity/service.ts:16-49`) (mencakup auth, generate, billing, dan `SUPPORT_REQUEST_SENT` di `apps/api/src/auth/service.ts:1984-1992`) | `prisma.userActivityLog` (`prisma/schema.prisma:394-413`) |
| 2. Background File Log Watcher | Daemon Service (`apps/telemetry/`) | - | - | `POST /api/logs/sync` | `syncLogFiles` (`apps/telemetry/src/log-sync.ts:230-295`) | Berkas lokal `logs/*.log` |
| 3. Ingest Log Database | Telemetry API (`apps/telemetry/`) | - | `POST /api/ingest` | `/api/ingest` | Handler `POST /api/ingest` (`apps/telemetry/src/index.ts:216-258`) | `prisma.systemLog` (`prisma/schema.prisma:368-392`) |
| 4. Akses Halaman Audit Admin | `/admin/audit` (`apps/web/app/admin/audit/page.tsx:61-83`) | - | `GET /api/admin/audit` | `/admin/audit` | `fetchAdminApi` (`apps/web/lib/server-api.ts:62-81`) | Session admin |
| 5. Pemuatan Audit Log Server | `apps/web/app/admin/audit/page.tsx:28` | - | `GET /api/admin/audit` | `/admin/audit` | `listAuditLogs` (`apps/api/src/admin/service.ts:708-755`) | `prisma.auditLog` (`prisma/schema.prisma:316-329`) |
| 6. Render Daftar Audit | `AdminAuditPageView` (`apps/web/views/admin/audit/admin-audit-view.tsx:6-34`) | - | - | - | `AdminAuditList` (`apps/web/views/admin/audit/components/audit-list.tsx:32-212`) | Komponen Mantine Paper & Pagination |
| 7. Inspeksi Aktivitas Spesifik User | Admin User Detail (`apps/web/views/admin/users/components/user-detail.tsx:40-70`) & `UserActivityTable` (`apps/web/views/admin/users/components/user-activity-table.tsx:30-34`) | - | `GET /api/admin/users/:id/activities` | `/admin/users/:id/activities` | `listUserActivities` (`apps/api/src/activity/service.ts:51-98`) (menampilkan label `apps/web/lib/admin.ts:95-96`) | `prisma.userActivityLog` (`prisma/schema.prisma:394-413`) |

---

## Journey 4: Eksplorasi Etalase Publik → `ShowcaseInspectorModal` → Coba di Studio (`satulabs:pending_remix`) → Login/Register → Auto-Fill `/app/generate`

Alur saat pengunjung beranda mengeksplorasi etalase kurasi galeri (`LandingModels`), membuka dialog inspeksi karya untuk melihat prompt dan model kanonik, memilih opsi "Coba Prompt Ini di Studio", dialihkan melalui proses autentikasi akun, lalu tiba di antarmuka Studio AI `/app/generate` dengan seluruh konfigurasi prompt terisi otomatis tanpa auto-submit.

### Diagram Alur Interaksi (Journey 4)

```mermaid
sequenceDiagram
  autonumber
  actor User as Pengunjung / User
  participant Models as LandingModels (apps/web/views/landing)
  participant Modal as ShowcaseInspectorModal (apps/web/views/landing)
  participant LandingHook as useLandingPage (apps/web/hooks)
  participant Storage as sessionStorage (satulabs:pending_remix)
  participant AuthBFF as guardian-auth (Login / Register / OTP)
  participant StudioPage as /app/generate (apps/web/app/app/generate)
  participant StudioHook as useGenerateStudio (apps/web/hooks)

  User->>Models: Klik salah satu kartu showcase galeri
  Models->>LandingHook: showcase.openInspector(item)
  LandingHook->>Modal: Set opened=true & item=item
  Modal-->>User: Tampilkan pratinjau AVIF/WebM, Prompt, Model Kanonik, Rasio, & Sparks

  User->>Modal: Klik tombol "Coba Prompt Ini di Studio"
  Modal->>LandingHook: handleTryPromptInStudio(item)
  LandingHook->>Storage: setPendingRemix({ prompt, modelId, mediaType, aspectRatio, ts })
  LandingHook->>Modal: closeInspector()

  alt Pengguna Belum Login
    LandingHook->>AuthBFF: login.openLogin()
    AuthBFF-->>User: Tampilkan LoginModal (atau Register/OTP challenge)
    User->>AuthBFF: Selesaikan otentikasi akun
    AuthBFF->>StudioPage: Redirect ke /app/generate (sessionStorage tetap utuh)
  else Pengguna Sudah Login
    LandingHook->>StudioPage: router.push('/app/generate')
  end

  StudioPage->>StudioHook: Inisialisasi hook useGenerateStudio
  StudioHook->>Storage: consumePendingRemix() (read-once & hapus key)
  StudioHook->>StudioHook: setPrompt, setMediaType, setAspectRatio, setModelId
  StudioHook-->>User: Form Studio terisi lengkap & fokus di textarea (Zero Auto-Submit)
  Note over User,StudioHook: Pengguna meninjau Sparks & menekan tombol Generate secara manual (Fase 5 Gate)
```

### Tabel Rantai Telusur Langkah (Journey 4)

| Langkah | Layar | Hook | FE endpoint | BE route | Service/Worker | Data |
|---|---|---|---|---|---|---|
| 1. Memuat Galeri Showcase | `/` (`apps/web/app/page.tsx:1-124`) | `useShowcase` (`apps/web/hooks/use-showcase.ts:30-80`) | `GET /api/catalog/showcase` | `/catalog/showcase` | `listPublicShowcase` (`apps/api/src/showcase/service.ts:29-88`) | `prisma.showcaseItem` (`prisma/schema.prisma:450-480`) |
| 2. Klik Kartu Showcase | `LandingModels` (`apps/web/views/landing/components/landing-models.tsx:50-130`) | `useShowcase` (`apps/web/hooks/use-showcase.ts:85-110`) | - | - | State `inspectorItem` | Objek `PublicShowcaseItem` |
| 3. Inspeksi Modal Karya | `ShowcaseInspectorModal` (`apps/web/views/landing/components/showcase-inspector-modal.tsx:1-198`) | - | `GET /api/catalog/showcase/:id/media` | `/catalog/showcase/:id/media` | `handleGetShowcaseMedia` (`apps/api/src/routes/showcase.ts:68-114`) | Streaming AVIF / WebM |
| 4. Klik Coba di Studio | `ShowcaseInspectorModal` (`apps/web/views/landing/components/showcase-inspector-modal.tsx:150-180`) | `useLandingPage` (`apps/web/hooks/use-landing-page.ts:93-118`) | - | - | `setPendingRemix` (`apps/web/lib/studio-config.ts:50-80`) | `sessionStorage` (`satulabs:pending_remix`) |
| 5. Autentikasi Pengunjung | `LoginModal` (`apps/web/views/landing/components/login-modal.tsx:1-181`) | `useLogin` (`apps/web/hooks/use-login.ts:31-120`) | `POST /api/user/login` | `/customer/login` | `apps/api/src/auth/service.ts:590-640` | `guardian-auth` |
| 6. Mendarat di Studio AI | `/app/generate` (`apps/web/app/app/generate/page.tsx:1-35`) | `useGenerateStudio` (`apps/web/hooks/use-generate-studio.ts:721-742`) | - | - | `consumePendingRemix` (`apps/web/lib/studio-config.ts:65-85`) | Auto-fill state klien (Prompt, Rasio, Model) |
