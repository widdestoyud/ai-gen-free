# Riset: Violation i2i & Discoverability Mode Spicy

- **Tanggal:** 2026-12-13
- **Status:** Baseline diambil; evaluasi pasca-rilis menyusul (+14 hari)
- **Keputusan turunan:** [ADR 0020](../adr/0020-spicy-cta-on-moderation-failure.md)
- **Rencana implementasi:** [`docs/superpowers/plans/2026-12-13-i2i-violation-spicy-cta.md`](../superpowers/plans/2026-12-13-i2i-violation-spicy-cta.md)

## 1. Latar belakang

Dari activity log admin, beberapa pelanggan yang masih punya banyak poin melakukan
image-to-image (i2i) berulang kali. Prompt mereka ditolak moderasi provider (W002),
lalu mereka berhenti memakai aplikasi. Prompt yang lebih longgar (konten dewasa 18+)
sebenarnya didukung lewat **mode Spicy**, tetapi pelanggan tidak menangkap konteks itu.

**Pertanyaan riset:** Bagaimana mengarahkan pelanggan ke generate yang sukses
(Standar atau Spicy), dengan pesan "jika ingin longgar, gunakan Spicy" yang dipahami
tepat di saat dibutuhkan?

## 2. Temuan flow aplikasi (dari kode)

| # | Temuan | Lokasi |
|---|---|---|
| F1 | Pill Standar/Spicy di studio **hanya dirender jika Spicy sudah aktif**. User Spicy-off tidak melihat petunjuk, link, atau state terkunci apa pun. | `apps/web/views/app/generate/components/generate-studio.tsx:214,473` |
| F2 | Satu-satunya saklar Spicy ada di Profil → Account Settings → "Spicy Mode". Deskripsinya menonjolkan risiko/gating (18+, larangan), bukan "untuk prompt yang ditolak". | `apps/web/views/app/profile/components/account-settings.tsx:658-700`, `messages/id.json:831` |
| F3 | Pesan W002 hanya meminta "sesuaikan pilihan kata". Pesan ini **tidak menyebut Spicy** dan tidak punya CTA. | `packages/core/src/job-messages.ts:4-5`, `apps/web/lib/job-status.ts:11-12` |
| F4 | Tidak ada pengecekan prompt sebelum dikirim ke provider. Penolakan selalu baru diketahui setelah antre dan proses. | `apps/api/src/jobs/service.ts:761-771` |
| F5 | Poin selalu di-release saat gagal, tanpa cooldown. Kerugian user berupa **waktu & frustrasi**, bukan poin. | `apps/worker/src/process-job.ts:440` |
| F6 | Aktivasi Spicy mensyaratkan tanggal lahir (A033) dan usia 18+ (A032). Consent pertama mencatat `spicyModeAcceptedAt`. | `apps/api/src/auth/service.ts:1163-1203` |
| F7 | Job W002 hanya menyimpan `errorCode`. Kategori violation tidak dipersist (hanya ada di `logs/siray`). | `prisma/schema.prisma:203` |

## 3. Studi kasus (data all-time sejak 2026-09-09; anekdotal)

Database masih kecil: **19 user, 211 job**. Angka di bawah adalah studi kasus,
**tidak signifikan secara statistik**. Data diambil via query `SET TRANSACTION READ ONLY`.
Tidak ada email, ID user, atau teks prompt yang dikutip.

- i2i: 28 job. 21 sukses, 7 gagal (W002 ×5, W003 ×1, W004 ×1).
- **Kelima W002 terjadi di `i2i-standard`.** `i2i-spicy`: 0 W002 dari 19 job.
- 2 user kena W002 di i2i. **Keduanya Spicy-off**, dan keduanya tidak pernah sukses
  setelah W002 terakhirnya. Median saldo tersisa: 475 poin.
- Pola yang terlihat: user mencoba ulang di Standar dengan variasi kata, tetap ditolak,
  lalu berhenti. Pilihan Spicy tidak pernah terlihat oleh mereka (F1, F3).

## 4. Taksonomi respons moderasi provider (`logs/siray`)

Dari 208 file log job, **46 berisi penolakan moderasi**. Tidak ada satu pun yang berasal
dari probe `[TEST:*]`.

| Pola respons | File | Arti |
|---|---|---|
| `failCode: ContentPolicyViolation` | 38 | Klasifikasi Siray (wrapper). Tidak membawa kategori. |
| `fail_reason: rejected by moderation … code: moderation_blocked` | 26 | Penolakan upstream, umumnya **generik**. |
| `… safety_violations=[sexual]` | 12 | **Satu-satunya kategori eksplisit** yang muncul. |
| Pesan "contact … Azure support ticket" | 8 | Penolakan upstream versi Azure, generik. |
| Kategori lain (violence, minor, dll.) | 0 | Belum pernah muncul. |

Sebanyak **34 dari 46** penolakan generik tanpa kategori. Konsekuensinya, pembedaan per kategori
(seksual vs kekerasan vs indikasi minor) **belum bisa diandalkan** dari respons provider
saat ini. Keputusannya: kategori dilewati dulu. Semua W002 di mode Standar diperlakukan
sama (lihat §5), dan taksonomi terus dikumpulkan dari log yang ada.

## 5. Keputusan (ringkas; detail di ADR 0020)

1. **W002 di model Standar:** tampilkan pesan lama, ditambah info tambahan dan CTA "Gunakan Mode Spicy".
2. **W002 di model Spicy:** pesan lama, tanpa CTA.
3. **Pill Spicy terkunci** di studio untuk user Spicy-off, dengan tooltip "untuk prompt lebih longgar (18+)".
4. **Satu flow aktivasi** untuk semua pintu masuk (Profil, CTA error, pill):
   - Belum isi tanggal lahir → pesan + tautan Profil (tab baru, agar prompt & gambar di studio tidak hilang).
   - Belum consent → modal consent eksisting.
   - Sudah consent → langsung aktif.
5. Setelah aktif, studio pindah ke Spicy. Prompt dan gambar tetap terisi, dan user klik Generate sendiri (tanpa auto-retry).
6. `PATCH /customer/profile` menerima `spicyModeSource` (`error_cta | studio_pill | profile`),
   yang dicatat di `UserActivityLog` metadata.
7. Copy CTA menegaskan: khusus konten dewasa 18+, konten anak di bawah umur dilarang di semua mode.
8. **Follow-up wajib:** kategori indikasi minor → pesan tegas tanpa CTA, dicatat untuk review admin
   di semua mode. Dikerjakan setelah taksonomi log cukup.

## 6. Metrik & baseline

**Metrik utama:** churn pasca-violation. **Metrik pendukung:** success rate tiga percobaan i2i pertama, dan aktivasi Spicy per sumber.

| Metrik | Definisi | Baseline 2026-12-13 |
|---|---|---|
| (a) Churn pasca-violation | User dengan ≥2 W002 i2i berturut-turut yang job terakhirnya W002 >7 hari lalu dan saldo > 0 | 2 user kena ≥2 W002 berturut-turut; 0 memenuhi definisi churn (job terakhir < 7 hari) |
| (b) Success rate 3 percobaan i2i pertama | Per user, 3 job i2i pertama, dipisah Standar vs Spicy | Standar 2/11 (18%), Spicy 1/1 |
| (c) Aktivasi Spicy per sumber | `profile.updated` dengan `metadata.spicyModeSource` (hanya dicatat saat Spicy **diaktifkan**, bukan dinonaktifkan) | 12 perubahan status Spicy, semuanya tanpa sumber (fitur belum ada) |

### Query (read-only; jalankan di dalam `SET TRANSACTION READ ONLY`)

```sql
-- (a) churn pasca-violation (i2i)
WITH js AS (
  SELECT j."userId", j."createdAt", j."errorCode",
    LAG(j."errorCode") OVER (PARTITION BY j."userId" ORDER BY j."createdAt") prev_err,
    ROW_NUMBER() OVER (PARTITION BY j."userId" ORDER BY j."createdAt" DESC) rn
  FROM "Job" j WHERE j.mode = 'i2i'),
hit AS (SELECT DISTINCT "userId" FROM js
  WHERE "errorCode" IN ('W002','PROVIDER_POLICY') AND prev_err IN ('W002','PROVIDER_POLICY')),
churn AS (SELECT js."userId" FROM js JOIN "Wallet" w ON w."userId" = js."userId"
  WHERE rn = 1 AND js."errorCode" IN ('W002','PROVIDER_POLICY') AND prev_err IN ('W002','PROVIDER_POLICY')
    AND js."createdAt" < now() - interval '7 days' AND w."availableCached" > 0)
SELECT (SELECT count(*) FROM hit) users_2x_violation, (SELECT count(*) FROM churn) churned;

-- (b) success rate 3 percobaan i2i pertama
WITH f AS (
  SELECT j.status,
    COALESCE(mc."isSpicy", j."modelId" ILIKE '%spicy%' OR j."modelId" ILIKE '%uncensored%') AS spicy,
    ROW_NUMBER() OVER (PARTITION BY j."userId" ORDER BY j."createdAt") rn
  FROM "Job" j LEFT JOIN "ModelCatalog" mc ON mc.mode = j.mode AND mc."modelId" = j."modelId"
  WHERE j.mode = 'i2i')
SELECT spicy, count(*) jobs, count(*) FILTER (WHERE status = 'succeeded') ok FROM f WHERE rn <= 3 GROUP BY spicy;

-- (c) aktivasi Spicy per sumber (source hanya ada pada aktivasi)
SELECT metadata->>'spicyModeSource' src, count(*) n
FROM "UserActivityLog"
WHERE action = 'profile.updated' AND metadata ? 'spicyModeSource'
GROUP BY 1;
```

Untuk evaluasi pasca-rilis, tambahkan filter `"createdAt" >= '<tanggal rilis>'` di setiap query.

## 7. Hasil evaluasi

- **Tanggal rilis:** 2026-12-14 (commit `267f0b0`).
- **Jadwal evaluasi:** 2026-12-28 — jalankan query (a)(b)(c) dengan filter `"createdAt" >= '2026-12-14'`.

_Hasil diisi pada 2026-12-28 (Task 8 rencana implementasi)._
