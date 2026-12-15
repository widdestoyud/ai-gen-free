# Architecture Decision Records

Baca urut. Mencabut keputusan = ADR baru, jangan edit diam-diam.

| ID | Keputusan |
|---|---|
| [0001](./0001-monorepo-split-api.md) | Next.js hanya UI; API + worker terpisah |
| [0002](./0002-prisma.md) | Prisma + PostgreSQL |
| [0003](./0003-single-session.md) | Satu sesi login |
| [0004](./0004-job-concurrency-cooldown.md) | 1 job aktif; cooldown setelah sukses |
| [0005](./0005-generation-providers.md) | Port generate; Siray adapter v1 |
| [0006](./0006-auth-not-firebase.md) | OTP sendiri, bukan Firebase Auth |
| [0007](./0007-docker.md) | Docker Compose kanonik |
| [0008](./0008-credits-hold.md) | Ledger hold/capture |
| [0009](./0009-object-storage-port.md) | Port ObjectStorage; MinIO/S3/R2 via parameter |
| [0010](./0010-nextauth-session.md) | Cookie sesi browser = NextAuth; identity tetap di API |
| [0011](./0011-mantine-ui.md) | UI kit Mantine; tanpa style inline |
| [0012](./0012-adapter-only-provider-swap.md) | Ganti provider = adapter + env; presentation/job/wallet tidak berubah |
| [0013](./0013-separation-of-concerns-hooks.md) | SoC di Web: Custom Hooks sebagai Controller; prefix error A/B/C/D/E/W; transaction_id |
| [0014](./0014-password-signup-device-verification.md) | Signup password, whitelist domain, OTP perangkat, rate limit terpusat |
| [0015](./0015-password-reset.md) | Reset kata sandi via tautan email, cooldown 1 jam / 24 jam, rate limit IP |
| [0016](./0016-json-body-payload-only.md) | Payload aksi hanya JSON body; dilarang query param |
| [0017](./0017-web-views-structure-and-api-mapping.md) | Struktur views halaman & mapping tabel endpoint API FE-BE |
| [0018](./0018-server-side-pagination-sorting-filtering.md) | Server-side query, paginasi, pengurutan, dan penyaringan seluruh API |
| [0019](./0019-template-gallery.md) | Galeri template permanen tanpa TTL, prefix `templates/`, ref `template-image:<id>`, gating spicy |
| [0020](./0020-spicy-cta-on-moderation-failure.md) | CTA mode Spicy saat W002 di model Standar; satu flow aktivasi; `spicyModeSource` di activity log (diusulkan) |
