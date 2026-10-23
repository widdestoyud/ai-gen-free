---
feature: home
guardian: guardian-home
doc_type: journey
source_commit: cb5f3d9
updated: 2026-10-23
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
  Note over User,AuthGuard: Serah terima penuh ke guardian-auth untuk submit kredensial & OTP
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
| 1. Pencatatan Aksi User | Backend Services (`apps/api/src/`) | - | - | Dipicu internal controller | `recordUserActivity` (`apps/api/src/activity/service.ts:16-49`) | `prisma.userActivityLog` (`prisma/schema.prisma:394-413`) |
| 2. Background File Log Watcher | Daemon Service (`apps/telemetry/`) | - | - | `POST /api/logs/sync` | `syncLogFiles` (`apps/telemetry/src/log-sync.ts:230-295`) | Berkas lokal `logs/*.log` |
| 3. Ingest Log Database | Telemetry API (`apps/telemetry/`) | - | `POST /api/ingest` | `/api/ingest` | Handler `POST /api/ingest` (`apps/telemetry/src/index.ts:216-258`) | `prisma.systemLog` (`prisma/schema.prisma:368-392`) |
| 4. Akses Halaman Audit Admin | `/admin/audit` (`apps/web/app/admin/audit/page.tsx:61-83`) | - | `GET /api/admin/audit` | `/admin/audit` | `fetchAdminApi` (`apps/web/lib/server-api.ts:62-81`) | Session admin |
| 5. Pemuatan Audit Log Server | `apps/web/app/admin/audit/page.tsx:28` | - | `GET /api/admin/audit` | `/admin/audit` | `listAuditLogs` (`apps/api/src/admin/service.ts:708-755`) | `prisma.auditLog` (`prisma/schema.prisma:316-329`) |
| 6. Render Daftar Audit | `AdminAuditPageView` (`apps/web/views/admin/audit/admin-audit-view.tsx:6-34`) | - | - | - | `AdminAuditList` (`apps/web/views/admin/audit/components/audit-list.tsx:32-212`) | Komponen Mantine Paper & Pagination |
| 7. Inspeksi Aktivitas Spesifik User | Admin User Detail (`apps/web/views/admin/users/components/user-detail.tsx:40-70`) | - | `GET /api/admin/users/:id/activities` | `/admin/users/:id/activities` | `listUserActivities` (`apps/api/src/activity/service.ts:51-98`) | `prisma.userActivityLog` (`prisma/schema.prisma:394-413`) |
