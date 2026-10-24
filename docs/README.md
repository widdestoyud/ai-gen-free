# Dokumentasi proyek

Indeks untuk manusia dan agen AI. Baca `AGENTS.md` di root dulu.

| Dokumen | Isi |
|---|---|
| [knowledge/00-MOC.md](./knowledge/00-MOC.md) | Vault Obsidian guardian per fitur (buka folder docs/knowledge di Obsidian) |
| [architecture.md](./architecture.md) | Sistem, batas aplikasi, alur, Docker |
| [adr/](./adr/) | Keputusan arsitektur yang dikunci (termasuk NextAuth, Mantine) |
| [../.kiro/steering/](../.kiro/steering/) | Steering Kiro (dan ringkasan stack) |
| [domain/auth.md](./domain/auth.md) | Email OTP, sesi tunggal |
| [domain/wallet.md](./domain/wallet.md) | Ledger poin, hold/capture |
| [domain/jobs.md](./domain/jobs.md) | Antrian, cooldown, 1 job aktif |
| [providers/generation-port.md](./providers/generation-port.md) | Kontrak provider + Siray |
| [providers/storage-port.md](./providers/storage-port.md) | Port file: MinIO / S3 / R2 via parameter |
| [strategy/business-strategy-references.md](./strategy/business-strategy-references.md) | Basis pengetahuan & referensi bisnis, marketing, sales dari destotoshokan |
| [strategy/business-strategy-plan.md](./strategy/business-strategy-plan.md) | Rencana strategi bisnis real, GTM, pricing & unit economics |
| [catatan-risiko-hukum-platform.md](./catatan-risiko-hukum-platform.md) | Risiko hukum platform (bukan nasihat hukum) |
| [archify/](./archify/) | Diagram interaktif (buka HTML di browser) |
| [archify/html/generate.workflow.html](./archify/html/generate.workflow.html) | Perjalanan generate: prompt sampai gambar |
| [github/milestones.md](./github/milestones.md) | Papan milestone/issue |
| [wiki/Home.md](./wiki/Home.md) | Naskah Wiki GitHub |

Product specs: [`product/program.md`](./product/program.md) — M2 pembayaran: unggah bukti + kurasi admin (`product/M2-wallet.md`)  
SDLC: [`../aidlc/README.md`](../aidlc/README.md)  
Prisma: [`../prisma/schema.prisma`](../prisma/schema.prisma)  
Compose: [`../docker-compose.yml`](../docker-compose.yml)
