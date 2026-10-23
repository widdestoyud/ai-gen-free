# Feature Guardians + SDLC Antigravity + Knowledge Vault — Design

Tanggal: 2026-10-23 · Repo: `ai-gen-free` (satulabs.id) · Status: menunggu persetujuan

## Intent & alasan

Aplikasi sudah stabil tetapi banyak menyimpang dari plan awal. Pemilik ingin setiap fitur punya **agen penjaga (guardian)** yang tahu persis ruang lingkup fiturnya: modul, halaman, endpoint, journey, apa yang bisa dan tidak bisa dilakukan. Tujuannya, pada development berikutnya guardian bisa **mencegah broken journey** dan **mempercepat analisis & RCA**. Pengetahuan setiap guardian disimpan sebagai **Vault Obsidian** yang hidup dan diperbarui di setiap siklus SDLC.

## Goals

1. Lima guardian fitur: `guardian-home`, `guardian-auth`, `guardian-order`, `guardian-billing`, `guardian-generate`.
2. Vault Obsidian `docs/knowledge/` yang diekstrak **dari kode aktual saat ini**, berisi lima dokumen per fitur: Interview/Job Desk (Q&A dengan bukti `file:baris`), Journey Flow (Mermaid), Modules & Endpoints, Capabilities & Boundaries, RCA & Pitfalls.
3. Tujuh agen SDLC yang sudah ada (`orchestrator`, `po`, `sa`, `be`, `fe`, `qa`, `doc`) dipindah ke skill Antigravity dengan SOP yang dipecah lebih detail.
4. Alur **Guardian Sandwich**: orchestrator meminta Guardian Brief (Pre-Flight) sebelum PO/SA/BE/FE bekerja, lalu meminta Guardian Review (Post-Flight) setelah QA, dilanjutkan sinkronisasi Vault oleh `doc`.

## Non-goals

- Tidak mengubah kode produk (`apps/`, `packages/`, `prisma/`).
- Tidak menambah script/test verifikasi yang di-commit.
- Tidak memindah atau menghapus `docs/domain/`, `docs/wiki/`, `docs/rca/`, `docs/adr/`. Vault hanya menautkan ke sana.
- Tidak menambah agen ke-6 untuk Admin atau Profil.

## Anti-goals (gagal meskipun "jalan")

- Dokumen Vault berisi klaim tanpa bukti `file:baris`, atau buktinya salah.
- Ada halaman atau endpoint FE yang tidak punya pemilik.
- Guardian menulis kode produk.
- Perubahan yang belum di-commit di `main` (payment/wallet) ikut tersentuh.

## Keputusan pemilik (dari sesi tanya-jawab)

| # | Keputusan |
|---|---|
| D1 | Pola koordinasi = **Opsi A Guardian Sandwich**. |
| D2 | Admin `/admin/*` dan Profil `/app/profile` **dibagi ke 5 guardian** sesuai domain. |
| D3 | Tetap 7 agen SDLC, SOP internal dipecah detail. |
| D4 | Vault di `docs/knowledge/`, dengan MOC, folder per fitur, frontmatter YAML, wikilinks, Mermaid, dan tautan ke `docs/rca` & `docs/adr`. |
| D5 | Isi diekstrak penuh dari kode sekarang, bukan template kosong. |
| D6 | Tanpa script test tambahan. |
| D7 | Post-Flight guardian bersifat **advisory**. Keputusan akhir di gerbang manusia. |
| D8 | Endpoint bersama: **satu pemilik utama + daftar konsumen**. Konsumen wajib ikut Pre-Flight bila endpoint disentuh. |
| D9 | Dokumen lama dibiarkan dan ditautkan. |
| D10 | Job desk = dokumen Q&A interview dengan bukti `file:baris` + ringkasan, disimpan di Vault, dirujuk dari skill. |
| D11 | Bahasa Indonesia (istilah teknis Inggris), branch baru, commit kecil per tugas. |
| D12 | Tool = **Antigravity**. SOP SDLC dipindah ke `.agents/skills/sdlc-*/SKILL.md`; `.grok/agents/*.md` jadi pointer. |
| D13 | **Semua** interaksi, termasuk tanya-jawab dan RCA, lewat `/sdlc-orchestrator`. |
| D14 | Eksekusi di **git worktree terpisah**. `main` tidak disentuh. |
| D15 | Commit `.obsidian/` minimal (`app.json`, `core-plugins.json`); `workspace*.json` di-gitignore. |

## Aturan kepemilikan (keputusan builder, berdasar D2 & D8)

Pemilik ditentukan per **(path, method)**. Konsumen = guardian lain yang hook/view-nya memanggil endpoint tersebut (bisa dibuktikan dengan grep).

- **Home**: halaman `/`, `/landing-page`, `/pricing`, `/privacy`, `/terms`, not-found, metadata `app/layout.tsx`; `GET /api/health`; `GET /api/admin/users/:id/activities`; `GET /api/admin/audit` + halaman `/admin/audit`; seluruh `apps/telemetry`.
- **Auth**: halaman `/auth/email`, `/auth/password`, `/app/profile`, `/admin/login`, `/admin/users`, `/admin/users/[id]`; `/api/user/*`, `/api/auth/*`, `/api/me`, `/api/customer/{register,login,password-change,profile}`, `/api/admin/{login,me,auth/logout,users,users/:id,settings/tester-account}`; route BFF khusus `register, login, logout, otp-request, otp-validation, email-validation, reset-password*, customer-profile, admin/login, session/[...nextauth]`; `middleware.ts`; BE-only `POST /auth/google`.
- **Order**: halaman `/app/order`, `/app/order/success`, `/app/order/failed`, `/app/checkout`, `/checkout`, `/payment/{success,failed,expired}`, `/admin/packages`, dan **page owner** `/admin/settings`; `GET /api/catalog/topup`, `GET /api/payment/methods`, `POST /api/invoices`, `/api/invoices/:id/{pay,payment-info,payment-status,proof}`, `/api/webhooks/*`, `/api/webhook/*`, `/api/admin/packages*`, `/api/admin/settings/payment`.
- **Billing**: halaman `/app/billing`, `/app/usage`, `/admin` (dashboard kurasi invoice); `/api/wallet`, `/api/wallet/ledger`, `GET /api/invoices`, `GET /api/invoices/:id`, `/api/invoices/events`, `/api/invoices/:id/cancel`, `/api/customer/invoices/:id/cancel`, `/api/admin/invoices*`, `/api/admin/notifications`, `/api/admin/users/:id/wallet/adjust`; `packages/wallet`.
- **Generate**: halaman `/app`, `/app/generate`, `/app/library`, `/jobs/[id]`, `/admin/models`, `/admin/jobs`, `/admin/jobs/[id]`; `/api/generate*`, `/api/jobs*`, `/api/customer/generated/*`, `/api/library`, `/api/customer/library`, `/api/chat/*`, `GET /api/catalog/generate`, `/api/customer-uploads*`, `/api/customer-images*`, `/api/customer/uploads*`, `/api/admin/{models*,model/*,jobs*,uploads*,settings/generate_cooldown_seconds}`; route BFF `generate/chat`, `generate/magic-prompt`; BE-only `/admin/users/:id/cooldown/reset`, `/admin/model/:provider/list`; `apps/worker`, `packages/providers-{siray,fal}`, `packages/storage`.
- **Halaman `/admin/settings`**: page owner Order. Bagian di dalamnya dimiliki per section: payment → Order, cooldown → Generate, tester-account → Auth.

## Alur Guardian Sandwich

```mermaid
flowchart TD
  U[Permintaan user via /sdlc-orchestrator] --> M{Mode}
  M -->|Tanya-jawab / RCA| G1[Guardian pemilik, read-only] --> R[Jawaban / RCA + update RCA-And-Pitfalls via doc]
  M -->|Perubahan| P[Lookup owner+konsumen di 00-MOC]
  P --> PF[PRE-FLIGHT: Guardian Brief tiap guardian terdampak]
  PF --> PO --> SA --> H1[Gerbang manusia] --> BE --> FE --> QA
  QA --> POST[POST-FLIGHT: Guardian Review advisory]
  POST --> H2[Gerbang manusia: terima/tolak]
  H2 --> D[doc: sinkron Vault + verifikasi bukti file:baris]
```

## Yang diserahkan ke builder

Susunan kalimat dokumen, isi Mermaid, pemilihan pertanyaan interview (minimal sesuai daftar di plan), dan detail SOP per sub-modul, selama mematuhi aturan di atas.
