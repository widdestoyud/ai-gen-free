---
feature: index
doc_type: moc
---

# Map of Content (MOC): Arsitektur Pengetahuan & Kepemilikan Sistem

> [!NOTE] Cara Pakai Vault Pengetahuan
> Vault ini adalah sumber kebenaran (*single source of truth*) pengetahuan domain dan arsitektur fitur untuk seluruh Guardian fitur dan peran SDLC Antigravity.
> - **Navigasi Fitur**: Gunakan MOC ini sebagai indeks sentral untuk menavigasi dokumen domain, alur journey, modul & endpoint, kapabilitas & batasan, serta riwayat RCA tiap fitur.
> - **Matriks Kepemilikan**: Sebelum merencanakan atau mereview perubahan kode (tahap Pre-Flight & Post-Flight), rujuk matriks kepemilikan halaman dan endpoint di bawah untuk menentukan guardian pemilik (*owner*) serta guardian lain yang berkepentingan (*konsumen*).
> - **Integritas Bukti**: Setiap klaim modul, endpoint, dan invariant wajib disertai bukti `file:baris` yang valid pada basis kode aktual (`HEAD` basis branch).

## Peta Navigasi Fitur & SDLC

- [[01-home/Interview-JobDesk|01-home (Home & Telemetry)]] — Halaman publik landing, pricing, terms/privacy, metadata SEO, audit activity log, dan sistem telemetry.
- [[02-auth/Interview-JobDesk|02-auth (Autentikasi & Pengguna)]] — Alur login/register email & password, verifikasi OTP, reset password, session NextAuth, profil pengguna, dan admin user management.
- [[03-order/Interview-JobDesk|03-order (Katalog Paket & Pembayaran)]] — Katalog paket koin, checkout & pembuatan invoice, integrasi payment gateway (Midtrans, DOKU, Dana, Xendit), upload bukti transfer manual, dan konfigurasi pembayaran.
- [[04-billing/Interview-JobDesk|04-billing (Dompet Koin & Ledger)]] — Manajemen saldo koin pengguna, ledger mutasi transaksi, kurasi persetujuan/pembatalan invoice admin, dan notifikasi transaksi.
- [[05-generate-library/Interview-JobDesk|05-generate (Studio AI & Eksekusi Job)]] — Antarmuka Studio AI generate, inpainting, katalog model AI (Siray & Fal.ai), antrean job BullMQ / worker, galeri media library, dan magic prompt.
- [[Guardian-Sandwich|Alur Proses SDLC Guardian Sandwich]] — Panduan orkestrasi 7 peran SDLC bersama 5 guardian fitur melalui gerbang Pre-Flight dan Post-Flight.

## Referensi Dokumen Pendukung

- [Dokumen Keputusan Arsitektur (ADR)](../adr/)
- [Laporan Analisis Akar Masalah (RCA)](../rca/)
- [Model Domain & Glosarium Konseptual](../domain/)

## Matriks Kepemilikan Halaman

| Route | Entry | View | Owner | Konsumen |
|---|---|---|---|---|
| `/` | `apps/web/app/page.tsx` | LandingPageView (`@/views/landing`) | home | auth, order |
| `/landing-page` | `apps/web/app/landing-page/page.tsx` | LandingPageView (`@/views/landing`) | home | auth, order |
| `/pricing` | `apps/web/app/pricing/page.tsx` | PricingPage (`apps/web/app/pricing/page.tsx`) | home | order |
| `/privacy` | `apps/web/app/privacy/page.tsx` | PrivacyPageView (`@/views/privacy`) | home | - |
| `/terms` | `apps/web/app/terms/page.tsx` | TermsPageView (`@/views/terms`) | home | - |
| `/admin/audit` | `apps/web/app/admin/audit/page.tsx` | AdminAuditPageView (`@/views/admin/audit`) | home | - |
| `/admin/showcase` | `apps/web/app/admin/showcase/page.tsx` | AdminShowcaseView (`@/views/admin/showcase`) | home | - |
| `/admin/legal` | `apps/web/app/admin/legal/page.tsx` | AdminLegalView (`@/views/admin/legal`) | home | - |
| `/auth/email` | `apps/web/app/auth/email/page.tsx` | EmailValidationView (`@/views/auth`) | auth | - |
| `/auth/password` | `apps/web/app/auth/password/page.tsx` | ResetPasswordView (`@/views/auth`) | auth | - |
| `/app/profile` | `apps/web/app/app/profile/page.tsx` | ProfilePageView (`@/views/app/profile`) | auth | - |
| `/app/support` | `apps/web/app/app/support/page.tsx` | SupportPageView (`@/views/app/support`) | auth | home, order, billing, generate |
| `/admin/login` | `apps/web/app/admin/login/page.tsx` | AdminLoginPage (`apps/web/app/admin/login/page.tsx`) | auth | - |
| `/admin/users` | `apps/web/app/admin/users/page.tsx` | AdminUsersPageView (`@/views/admin/users`) | auth | - |
| `/admin/users/[id]` | `apps/web/app/admin/users/[id]/page.tsx` | AdminUserDetail (`@/views/admin/users/components/user-detail`) | auth | billing, home |
| `/app/order` | `apps/web/app/app/order/page.tsx` | OrderPageView (`@/views/app/order`) | order | billing |
| `/app/order/success` | `apps/web/app/app/order/success/page.tsx` | PaymentSuccessView (`@/views/payment`) | order | - |
| `/app/order/failed` | `apps/web/app/app/order/failed/page.tsx` | PaymentFailedView (`@/views/payment`) | order | - |
| `/app/checkout` | `apps/web/app/app/checkout/page.tsx` | CheckoutPage (`apps/web/app/checkout/page.tsx`) | order | - |
| `/checkout` | `apps/web/app/checkout/page.tsx` | CheckoutView (`@/views/checkout`) | order | - |
| `/payment/success` | `apps/web/app/payment/success/page.tsx` | PaymentSuccessView (`@/views/payment`) | order | - |
| `/payment/failed` | `apps/web/app/payment/failed/page.tsx` | PaymentFailedView (`@/views/payment`) | order | - |
| `/payment/expired` | `apps/web/app/payment/expired/page.tsx` | PaymentExpiredView (`@/views/payment`) | order | - |
| `/admin/packages` | `apps/web/app/admin/packages/page.tsx` | AdminPackagesPageView (`@/views/admin/packages`) | order | - |
| `/admin/settings` | `apps/web/app/admin/settings/page.tsx` | AdminSettingsPageView (`@/views/admin/settings`) | order | auth, generate |
| `/app/billing` | `apps/web/app/app/billing/page.tsx` | BillingPageView (`@/views/app/billing`) | billing | generate, order |
| `/app/usage` | `apps/web/app/app/usage/page.tsx` | UsagePageView (`@/views/app/usage`) | billing | generate |
| `/admin` | `apps/web/app/admin/page.tsx` | AdminHomeView (`@/views/admin`) | billing | order |
| `/app` | `apps/web/app/app/page.tsx` | AppIndexPage (`apps/web/app/app/page.tsx`) | generate | - |
| `/app/generate` | `apps/web/app/app/generate/page.tsx` | GeneratePageView (`@/views/app/generate`) | generate | billing |
| `/app/library` | `apps/web/app/app/library/page.tsx` | LibraryPageView (`@/views/app/library`) | generate | - |
| `/jobs/[id]` | `apps/web/app/jobs/[id]/page.tsx` | JobPageView (`@/views/jobs`) | generate | - |
| `/admin/models` | `apps/web/app/admin/models/page.tsx` | AdminModelsView (`@/views/admin/models`) | generate | - |
| `/admin/jobs` | `apps/web/app/admin/jobs/page.tsx` | AdminJobsPageView (`@/views/admin/jobs`) | generate | - |
| `/admin/jobs/[id]` | `apps/web/app/admin/jobs/[id]/page.tsx` | AdminJobDetail (`@/views/admin/jobs/components/job-detail`) | generate | - |

## Matriks Kepemilikan Endpoint

| Method | FE path | BE path | Owner | Konsumen |
|---|---|---|---|---|
| POST | `/api/generate` | `/jobs` | generate | - |
| GET | `/api/generate` | `/customer/generated-lists` | generate | - |
| GET | `/api/generate/:id` | `/customer/generated/:id` | generate | billing |
| PATCH | `/api/generate/:id` | `/customer/generated/:id` | generate | - |
| GET | `/api/customer/generated/:id` | `/customer/generated/:id` | generate | - |
| PATCH | `/api/customer/generated/:id` | `/customer/generated/:id` | generate | - |
| GET | `/api/generate/:id/file` | `/customer/generated/:id/file` | generate | - |
| GET | `/api/generate/:id/events` | `/customer/generated/:id/events` | generate | - |
| GET | `/api/jobs/:id/events` | `/customer/generated/:id/events` | generate | - |
| GET | `/api/library` | `/customer/library` | generate | - |
| GET | `/api/customer/library` | `/customer/library` | generate | - |
| GET | `/api/jobs` | `/customer/generated-lists` | generate | - |
| GET | `/api/jobs/:id` | `/customer/generated/:id` | generate | - |
| PATCH | `/api/jobs/:id` | `/customer/generated/:id` | generate | - |
| GET | `/api/jobs/:id/file` | `/customer/generated/:id/file` | generate | - |
| POST | `/api/jobs` | `/jobs` | generate | - |
| POST | `/api/generate/siray/:modelSlug` | `/generate/siray/:modelSlug` | generate | - |
| POST | `/api/generate/falai/:modelSlug` | `/generate/falai/:modelSlug` | generate | - |
| POST | `/api/generate/fal/:modelSlug` | `/generate/fal/:modelSlug` | generate | - |
| POST | `/api/generate/image-edit` | `/generate/image-edit` | generate | - |
| POST | `/api/generate/image-edit/:modelSlug` | `/generate/image-edit/:modelSlug` | generate | - |
| POST | `/api/generate/inpaint-qwen` | `/generate/image-edit` | generate | - |
| POST | `/api/generate/inpaint-zit` | `/generate/image-edit` | generate | - |
| POST | `/api/generate/inpaint` | `/generate/image-edit` | generate | - |
| POST | `/api/generate/inpaint/:modelSlug` | `/generate/image-edit/:modelSlug` | generate | - |
| POST | `/api/generate/chat` | `/generate/chat` | generate | - |
| POST | `/api/generate/magic-prompt` | `/generate/magic-prompt` | generate | - |
| POST | `/api/chat/magic-prompt` | `/chat/magic-prompt` | generate | - |
| GET | `/api/chat/sessions` | `/customer/chat/sessions` | generate | - |
| POST | `/api/user/register` | `/customer/register` | auth | - |
| POST | `/api/customer/register` | `/customer/register` | auth | - |
| POST | `/api/user/login` | `/customer/login` | auth | - |
| POST | `/api/customer/login` | `/customer/login` | auth | - |
| POST | `/api/user/logout` | `/customer/logout` | auth | - |
| POST | `/api/auth/logout` | `/customer/logout` | auth | - |
| POST | `/api/auth/otp` | `/auth/otp` | auth | - |
| POST | `/api/auth/otp/request` | `/auth/otp` | auth | - |
| POST | `/api/auth/otp/verify` | `/auth/otp-validation` | auth | - |
| POST | `/api/auth/otp-validation` | `/auth/otp-validation` | auth | - |
| POST | `/api/auth/email-validation` | `/auth/email-validation` | auth | - |
| POST | `/api/auth/password-reset` | `/auth/password-reset` | auth | - |
| POST | `/api/auth/password-reset-validation` | `/auth/password-reset-validation` | auth | - |
| POST | `/api/auth/password-reset-confirm` | `/auth/password-reset-confirm` | auth | - |
| POST | `/api/customer/password-change` | `/customer/password-change` | auth | - |
| POST | `/api/user/password-change` | `/customer/password-change` | auth | - |
| GET | `/api/user/profile` | `/customer/profile` | auth | - |
| PATCH | `/api/user/profile` | `/customer/profile` | auth | - |
| PUT | `/api/user/profile` | `/customer/profile` | auth | - |
| GET | `/api/customer/profile` | `/customer/profile` | auth | - |
| PATCH | `/api/customer/profile` | `/customer/profile` | auth | - |
| PUT | `/api/customer/profile` | `/customer/profile` | auth | - |
| POST | `/api/support` | `/customer/support` | auth | home, order, billing, generate |
| POST | `/api/customer/support` | `/customer/support` | auth | home, order, billing, generate |
| GET | `/api/me` | `/customer/profile` | auth | generate |
| GET | `/api/wallet` | `/customer/coin` | billing | generate, order |
| GET | `/api/wallet/ledger` | `/customer/coin/ledger` | billing | - |
| GET | `/api/catalog/generate` | `/customer/models` | generate | - |
| GET | `/api/catalog/showcase` | `/catalog/showcase` | home | - |
| GET | `/api/catalog/showcase/:id/media` | `/catalog/showcase/:id/media` | home | - |
| GET | `/api/catalog/legal/:slug` | `/catalog/legal/:slug` | home | - |
| GET | `/api/catalog/topup` | `/customer/packages` | order | - |
| POST | `/api/invoices` | `/invoices` | order | - |
| GET | `/api/invoices` | `/invoices` | billing | order |
| GET | `/api/invoices/events` | `/invoices/events` | billing | order |
| GET | `/api/invoices/:id` | `/invoices/:id` | billing | - |
| POST | `/api/invoices/:id/proof` | `/invoices/:id/proof` | order | - |
| POST | `/api/invoices/:id/cancel` | `/invoices/:id/cancel` | billing | order |
| POST | `/api/customer/invoices/:id/cancel` | `/invoices/:id/cancel` | billing | order |
| POST | `/api/admin/login` | `/admin/login` | auth | - |
| GET | `/api/admin/me` | `/admin/me` | auth | - |
| POST | `/api/admin/auth/logout` | `/admin/logout` | auth | - |
| GET | `/api/admin/users` | `/admin/users` | auth | - |
| GET | `/api/admin/users/:id` | `/admin/users/:id` | auth | - |
| GET | `/api/admin/users/:id/activities` | `/admin/users/:id/activities` | home | auth |
| POST | `/api/admin/users/:id/wallet/adjust` | `/admin/topup/poin/:id` | billing | auth |
| GET | `/api/admin/settings/payment` | `/admin/settings/payment` | order | - |
| PUT | `/api/admin/settings/payment` | `/admin/settings/payment` | order | - |
| PATCH | `/api/admin/settings/payment` | `/admin/settings/payment` | order | - |
| GET | `/api/admin/settings/tester-account` | `/admin/settings/tester-account` | auth | order |
| PUT | `/api/admin/settings/tester-account` | `/admin/settings/tester-account` | auth | order |
| PATCH | `/api/admin/settings/tester-account` | `/admin/settings/tester-account` | auth | order |
| GET | `/api/admin/settings/generate_cooldown_seconds` | `/admin/settings/generate_cooldown_seconds` | generate | order |
| PUT | `/api/admin/settings/generate_cooldown_seconds` | `/admin/settings/generate_cooldown_seconds` | generate | order |
| GET | `/api/admin/models/settings` | `/admin/models/settings` | generate | - |
| PUT | `/api/admin/models/settings` | `/admin/models/settings` | generate | - |
| GET | `/api/admin/models` | `/admin/models` | generate | - |
| PATCH | `/api/admin/models/:id` | `/admin/model/:id` | generate | - |
| PUT | `/api/admin/models/:id` | `/admin/model/:id` | generate | - |
| PATCH | `/api/admin/model/:id` | `/admin/model/:id` | generate | - |
| PUT | `/api/admin/model/:id` | `/admin/model/:id` | generate | - |
| GET | `/api/admin/jobs` | `/admin/jobs` | generate | - |
| GET | `/api/admin/jobs/:id` | `/admin/jobs/:id` | generate | - |
| GET | `/api/admin/jobs/:id/file` | `/admin/jobs/:id/file` | generate | - |
| POST | `/api/admin/jobs/:id/promote-showcase` | `/admin/jobs/:id/promote-showcase` | generate | home |
| GET | `/api/admin/invoices` | `/admin/invoices` | billing | - |
| GET | `/api/admin/invoices/events` | `/admin/invoices/events` | billing | - |
| GET | `/api/admin/invoices/:id/proof` | `/admin/invoices/:id/proof` | billing | - |
| GET | `/api/admin/invoices/:id/file` | `/admin/invoices/:id/file` | billing | - |
| POST | `/api/admin/invoices/:id/approve` | `/admin/invoices/:id/approve` | billing | - |
| POST | `/api/admin/invoices/:id/reject` | `/admin/invoices/:id/reject` | billing | - |
| POST | `/api/admin/invoices/:id/cancel` | `/admin/invoices/:id/cancel` | billing | - |
| GET | `/api/admin/invoices/:id/payment-status` | `/admin/invoices/:id/payment-status` | billing | - |
| GET | `/api/admin/notifications` | `/admin/notifications` | billing | - |
| GET | `/api/admin/audit` | `/admin/audit` | home | - |
| GET | `/api/admin/showcase` | `/admin/showcase` | home | - |
| POST | `/api/admin/showcase` | `/admin/showcase` | home | - |
| PATCH | `/api/admin/showcase/:id` | `/admin/showcase/:id` | home | - |
| DELETE | `/api/admin/showcase/:id` | `/admin/showcase/:id` | home | - |
| GET | `/api/admin/legal` | `/admin/legal` | home | - |
| PUT | `/api/admin/legal/:slug` | `/admin/legal/:slug` | home | - |
| GET | `/api/admin/packages` | `/admin/packages` | order | - |
| POST | `/api/admin/packages` | `/admin/packages` | order | - |
| GET | `/api/admin/packages/:id` | `/admin/packages/:id` | order | - |
| PATCH | `/api/admin/packages/:id` | `/admin/packages/:id` | order | - |
| DELETE | `/api/admin/packages/:id` | `/admin/packages/:id` | order | - |
| POST | `/api/customer-uploads` | `/customer/uploads` | generate | - |
| DELETE | `/api/customer-uploads/:id` | `/customer/uploads/:id` | generate | - |
| PATCH | `/api/customer-uploads/:id` | `/customer/uploads/:id` | generate | - |
| GET | `/api/customer-uploads/:id/file` | `/customer/uploads/:id/file` | generate | - |
| GET | `/api/customer-images` | `/customer/uploads` | generate | - |
| DELETE | `/api/customer-images/:id` | `/customer/uploads/:id` | generate | - |
| PATCH | `/api/customer-images/:id` | `/customer/uploads/:id` | generate | - |
| GET | `/api/customer-images/:id/file` | `/customer/uploads/:id/file` | generate | - |
| POST | `/api/customer/uploads` | `/customer/uploads` | generate | - |
| GET | `/api/customer/uploads` | `/customer/uploads` | generate | - |
| DELETE | `/api/customer/uploads/:id` | `/customer/uploads/:id` | generate | - |
| PATCH | `/api/customer/uploads/:id` | `/customer/uploads/:id` | generate | - |
| GET | `/api/customer/uploads/:id/file` | `/customer/uploads/:id/file` | generate | - |
| POST | `/api/admin/uploads` | `/admin/uploads` | generate | - |
| GET | `/api/admin/uploads` | `/admin/uploads` | generate | - |
| DELETE | `/api/admin/uploads/:id` | `/admin/uploads/:id` | generate | - |
| PATCH | `/api/admin/uploads/:id` | `/admin/uploads/:id` | generate | - |
| GET | `/api/admin/uploads/:id/file` | `/admin/uploads/:id/file` | generate | - |
| POST | `/api/admin/uploads/sync` | `/admin/uploads/sync` | generate | - |
| POST | `/api/invoices/:id/pay` | `/invoices/:id/pay` | order | - |
| GET | `/api/invoices/:id/payment-status` | `/invoices/:id/payment-status` | order | - |
| GET | `/api/invoices/:id/payment-info` | `/invoices/:id/payment-info` | order | - |
| GET | `/api/payment/methods` | `/payment/methods` | order | - |
| POST | `/api/webhooks/midtrans` | `/webhooks/midtrans` | order | - |
| POST | `/api/webhooks/xendit` | `/webhooks/xendit` | order | - |
| POST | `/api/webhook/xendit` | `/webhooks/xendit` | order | - |
| POST | `/api/webhooks/doku` | `/webhooks/doku` | order | - |
| POST | `/api/webhook/doku` | `/webhooks/doku` | order | - |
| POST | `/api/webhooks/dana` | `/webhooks/dana` | order | - |
| GET | `/api/health` | `/api/health` | home | - |
