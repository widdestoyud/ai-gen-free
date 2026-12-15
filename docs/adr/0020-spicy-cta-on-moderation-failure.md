# ADR 0020 — CTA Mode Spicy saat Generate Ditolak Moderasi (W002)

**Status:** diusulkan  
**Tanggal:** 2026-12-13  
**Terkait:** ADR 0011 (Mantine), ADR 0013 (SoC hooks, prefix error W), ADR 0016 (JSON body)  
**Riset:** [`docs/research/2026-12-13-i2i-violation-spicy.md`](../research/2026-12-13-i2i-violation-spicy.md)

## Konteks

Pelanggan dengan saldo poin besar berulang kali gagal di i2i mode Standar karena prompt ditolak moderasi provider (W002), lalu berhenti memakai aplikasi. Mode Spicy (18+) yang mendukung prompt lebih longgar tidak terlihat dari studio: pill Standar/Spicy hanya muncul jika Spicy sudah aktif, dan pesan W002 hanya meminta "sesuaikan pilihan kata". Respons provider mayoritas generik (`moderation_blocked` tanpa kategori), sehingga pembedaan kategori violation belum andal.

## Keputusan

1. **W002/`PROVIDER_POLICY` pada model non-spicy** → pesan W002 eksisting tetap tampil, **ditambah** info tambahan dan CTA "Gunakan Mode Spicy". Pesan di `packages/core/src/job-messages.ts` tidak diubah.
2. **W002 pada model spicy** → pesan eksisting, tanpa CTA.
3. **Pill Spicy terkunci** ditampilkan di studio untuk user Spicy-off (ikon gembok + tooltip "untuk prompt lebih longgar (18+)").
4. **Satu flow aktivasi** untuk semua pintu masuk (Profil, CTA error, pill terkunci), lewat satu hook `useSpicyActivation`:
   - Sudah aktif → langsung pindah ke Spicy.
   - Sudah pernah consent (`spicyModeAcceptedAt`) → aktifkan langsung.
   - Belum isi tanggal lahir → di studio: pesan + tautan Profil (`/app/profile`) di tab baru agar prompt & gambar tidak hilang; di Profil: pesan eksisting.
   - Selain itu → modal consent eksisting (`SpicyConsentModal`).
   Validasi DOB & 18+ tetap di API (A032/A033); UI tidak dipercaya.
5. Setelah aktif dari studio, filter pindah ke Spicy; prompt & gambar tetap terisi; **tanpa auto-retry**.
6. `PATCH /customer/profile` menerima field opsional `spicyModeSource` ∈ `error_cta | studio_pill | profile` (JSON body). Nilai valid dicatat di `UserActivityLog.metadata.spicyModeSource` hanya ketika Spicy **diaktifkan**; nilai tak valid diabaikan tanpa error.
7. **Tanpa** perubahan skema DB, **tanpa** kode error / sub-kode baru, **tanpa** perubahan worker. Kategori violation tetap hanya di `logs/siray`.
8. Copy CTA wajib menyatakan: khusus konten dewasa 18+; konten yang melibatkan anak di bawah umur dilarang di semua mode. Copy tidak menyebut nama model/provider upstream.

## Konsekuensi

- Pelanggan yang ditolak di Standar langsung mendapat jalur yang jelas; perubahan bersifat aditif (pesan lama tetap ada), user Spicy-on tidak merasakan perubahan selain pill yang diekstrak ke satu komponen.
- Karena kategori tidak dibedakan, penolakan yang sebenarnya terkait indikasi minor di mode Standar **tetap melihat CTA**. Mitigasi sementara: copy larangan minor (butir 8) + validasi usia di API.
- **Follow-up wajib:** setelah taksonomi `logs/siray` cukup, kategori indikasi minor → pesan tegas tanpa CTA di semua mode + catatan untuk review admin (ADR baru).
- Evaluasi: before/after 14 hari (churn pasca-violation, success rate 3 percobaan i2i pertama, aktivasi per `spicyModeSource`), query di dokumen riset.
