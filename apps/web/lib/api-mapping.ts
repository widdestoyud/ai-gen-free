/**
 * Mapping tabel endpoint Frontend (Next.js /api/*) ke Backend API (Fastify kanonik).
 * 
 * Struktur:
 * - FE: Path yang dipanggil dari browser / Next.js client
 * - BE: Path kanonik yang dihandle oleh Fastify API backend
 * - method: HTTP Method (GET, POST, PATCH, PUT, DELETE, atau ALL)
 * - description: Deskripsi fungsi endpoint
 */

export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE" | "ALL";

export type ApiRouteMapping = {
  FE: string;
  BE: string;
  method?: HttpMethod;
  description?: string;
};

export const API_MAPPINGS: readonly ApiRouteMapping[] = [
  // -------------------------------------------------------------
  // Showcase & Legal CMS (TASK-20261024-LP-REVAMP)
  // -------------------------------------------------------------
  {
    FE: "/api/catalog/showcase",
    BE: "/catalog/showcase",
    method: "GET",
    description: "Ambil daftar karya showcase galeri inspirasi publik",
  },
  {
    FE: "/api/catalog/showcase/:id/media",
    BE: "/catalog/showcase/:id/media",
    method: "GET",
    description: "Pratinjau media item showcase publik",
  },
  {
    FE: "/api/catalog/legal/:slug",
    BE: "/catalog/legal/:slug",
    method: "GET",
    description: "Ambil klausul dokumen legal publik (terms, privacy, upload-policy)",
  },
  {
    FE: "/api/admin/showcase",
    BE: "/admin/showcase",
    method: "GET",
    description: "Daftar manajemen showcase kurasi admin dengan pagination & filter",
  },
  {
    FE: "/api/admin/showcase",
    BE: "/admin/showcase",
    method: "POST",
    description: "Tambah item showcase galeri baru oleh admin",
  },
  {
    FE: "/api/admin/showcase/:id",
    BE: "/admin/showcase/:id",
    method: "PATCH",
    description: "Update item showcase galeri oleh admin",
  },
  {
    FE: "/api/admin/showcase/:id",
    BE: "/admin/showcase/:id",
    method: "DELETE",
    description: "Hapus item showcase galeri oleh admin",
  },
  {
    FE: "/api/admin/jobs/:id/promote-showcase",
    BE: "/admin/jobs/:id/promote-showcase",
    method: "POST",
    description: "Promosikan hasil render job berhasil ke etalase showcase",
  },
  {
    FE: "/api/admin/legal",
    BE: "/admin/legal",
    method: "GET",
    description: "Daftar klausul dokumen legal dan histori broadcast untuk admin",
  },
  {
    FE: "/api/admin/legal/:slug",
    BE: "/admin/legal/:slug",
    method: "PUT",
    description: "Perbarui klausul dokumen legal dan picu broadcast email oleh admin",
  },
  // -------------------------------------------------------------
  // 1. Media, Library & Jobs
  // -------------------------------------------------------------
  {
    FE: "/api/generate",
    BE: "/jobs",
    method: "POST",
    description: "Submit request job generate baru",
  },
  {
    FE: "/api/generate",
    BE: "/customer/generated-lists",
    method: "GET",
    description: "Daftar job generate pengguna",
  },
  {
    FE: "/api/generate/:id",
    BE: "/customer/generated/:id",
    method: "ALL",
    description: "Detail data job generate spesifik dan update alias (PATCH)",
  },
  {
    FE: "/api/customer/generated/:id",
    BE: "/customer/generated/:id",
    method: "ALL",
    description: "Detail data job generate spesifik dan update alias (kanonik)",
  },
  {
    FE: "/api/generate/:id/file",
    BE: "/customer/generated/:id/file",
    method: "GET",
    description: "Unduh file biner hasil render job",
  },
  {
    FE: "/api/generate/:id/events",
    BE: "/customer/generated/:id/events",
    method: "GET",
    description: "Server-Sent Events streaming progress & status job generate realtime",
  },
  {
    FE: "/api/jobs/:id/events",
    BE: "/customer/generated/:id/events",
    method: "GET",
    description: "Server-Sent Events streaming progress & status job generate realtime (alias)",
  },
  {
    FE: "/api/library",
    BE: "/customer/library",
    method: "GET",
    description: "Daftar riwayat seluruh media (generated image/video dan uploaded images) pelanggan dengan batas 20 per halaman",
  },
  {
    FE: "/api/customer/library",
    BE: "/customer/library",
    method: "GET",
    description: "Daftar riwayat seluruh media pelanggan (kanonik)",
  },
  {
    FE: "/api/jobs",
    BE: "/customer/generated-lists",
    method: "GET",
    description: "Daftar job generate pengguna (alias)",
  },
  {
    FE: "/api/jobs/:id",
    BE: "/customer/generated/:id",
    method: "ALL",
    description: "Detail data job generate spesifik dan update alias (alias)",
  },
  {
    FE: "/api/jobs/:id/file",
    BE: "/customer/generated/:id/file",
    method: "GET",
    description: "Unduh file biner hasil render job (alias)",
  },
  {
    FE: "/api/jobs",
    BE: "/jobs",
    method: "POST",
    description: "Submit request job generate gambar baru (alias)",
  },
  {
    FE: "/api/generate/siray/:modelSlug",
    BE: "/generate/siray/:modelSlug",
    method: "POST",
    description: "Submit generate langsung ke adapter Siray",
  },
  {
    FE: "/api/generate/falai/:modelSlug",
    BE: "/generate/falai/:modelSlug",
    method: "POST",
    description: "Submit generate langsung ke adapter fal.ai",
  },
  {
    FE: "/api/generate/fal/:modelSlug",
    BE: "/generate/fal/:modelSlug",
    method: "POST",
    description: "Submit generate langsung ke adapter fal.ai (alias)",
  },
  {
    FE: "/api/generate/image-edit",
    BE: "/generate/image-edit",
    method: "POST",
    description: "Submit inpainting / image edit ke model Flux LoRA (fal-ai/flux-lora/inpainting)",
  },
  {
    FE: "/api/generate/image-edit/:modelSlug",
    BE: "/generate/image-edit/:modelSlug",
    method: "POST",
    description: "Submit inpainting / image edit dengan slug spesifik",
  },
  {
    FE: "/api/generate/inpaint-qwen",
    BE: "/generate/image-edit",
    method: "POST",
    description: "Submit inpainting (alias ke /generate/image-edit)",
  },
  {
    FE: "/api/generate/inpaint-zit",
    BE: "/generate/image-edit",
    method: "POST",
    description: "Submit inpainting ke model Qwen / ZIT alias",
  },
  {
    FE: "/api/generate/inpaint",
    BE: "/generate/image-edit",
    method: "POST",
    description: "Submit inpainting gambar dengan mask",
  },
  {
    FE: "/api/generate/inpaint/:modelSlug",
    BE: "/generate/image-edit/:modelSlug",
    method: "POST",
    description: "Submit inpainting dengan slug spesifik",
  },
  {
    FE: "/api/generate/chat",
    BE: "/generate/chat",
    method: "POST",
    description: "Chat completion multi-turn / session-based",
  },
  {
    FE: "/api/generate/magic-prompt",
    BE: "/generate/magic-prompt",
    method: "POST",
    description: "Magic prompt enhancer untuk memperjelas prompt visual",
  },
  {
    FE: "/api/chat/magic-prompt",
    BE: "/chat/magic-prompt",
    method: "POST",
    description: "Magic prompt enhancer (alias)",
  },
  {
    FE: "/api/chat/sessions",
    BE: "/customer/chat/sessions",
    method: "GET",
    description: "Daftar sesi riwayat chat pengguna",
  },
  {
    FE: "/api/templates",
    BE: "/customer/templates",
    method: "GET",
    description: "Daftar galeri template aktif untuk pelanggan",
  },
  {
    FE: "/api/templates/categories",
    BE: "/customer/templates/categories",
    method: "GET",
    description: "Daftar kategori template aktif untuk pelanggan",
  },
  {
    FE: "/api/templates/:id/use",
    BE: "/customer/templates/:id/use",
    method: "POST",
    description: "Catat penggunaan template oleh pelanggan",
  },
  {
    FE: "/api/templates/images/:id/file",
    BE: "/customer/templates/images/:id/file",
    method: "GET",
    description: "Stream berkas gambar template untuk referensi studio",
  },
  {
    FE: "/api/templates/:id/cover",
    BE: "/customer/templates/:id/cover",
    method: "GET",
    description: "Stream berkas cover template untuk kartu galeri studio",
  },
  {
    FE: "/api/templates/:id/video",
    BE: "/customer/templates/:id/video",
    method: "GET",
    description: "Stream berkas video preview template untuk kartu galeri studio",
  },

  // -------------------------------------------------------------
  // 2. Auth & Pelanggan (Registrasi, OTP, Reset Password)
  // -------------------------------------------------------------
  {
    FE: "/api/user/register",
    BE: "/customer/register",
    method: "POST",
    description: "Registrasi pelanggan baru (whitelist gmail, yahoo, ymail)",
  },
  {
    FE: "/api/customer/register",
    BE: "/customer/register",
    method: "POST",
    description: "Registrasi pelanggan baru (alias kanonik)",
  },
  {
    FE: "/api/user/login",
    BE: "/customer/login",
    method: "POST",
    description: "Login pelanggan dengan email & password",
  },
  {
    FE: "/api/customer/login",
    BE: "/customer/login",
    method: "POST",
    description: "Login pelanggan kanonik",
  },
  {
    FE: "/api/user/logout",
    BE: "/customer/logout",
    method: "POST",
    description: "Logout sesi pelanggan",
  },
  {
    FE: "/api/auth/logout",
    BE: "/customer/logout",
    method: "POST",
    description: "Logout sesi auth pelanggan",
  },
  {
    FE: "/api/auth/otp",
    BE: "/auth/otp",
    method: "POST",
    description: "Request / kirim ulang kode OTP ke email",
  },
  {
    FE: "/api/auth/otp/request",
    BE: "/auth/otp",
    method: "POST",
    description: "Request kode OTP ke email (alias)",
  },
  {
    FE: "/api/auth/otp/verify",
    BE: "/auth/otp-validation",
    method: "POST",
    description: "Validasi kode OTP pelanggan",
  },
  {
    FE: "/api/auth/otp-validation",
    BE: "/auth/otp-validation",
    method: "POST",
    description: "Validasi kode OTP kanonik",
  },
  {
    FE: "/api/auth/email-validation",
    BE: "/auth/email-validation",
    method: "POST",
    description: "Validasi token verifikasi email pelanggan",
  },
  {
    FE: "/api/auth/password-reset",
    BE: "/auth/password-reset",
    method: "POST",
    description: "Permintaan reset password via email",
  },
  {
    FE: "/api/auth/password-reset-validation",
    BE: "/auth/password-reset-validation",
    method: "POST",
    description: "Validasi token reset password",
  },
  {
    FE: "/api/auth/password-reset-confirm",
    BE: "/auth/password-reset-confirm",
    method: "POST",
    description: "Konfirmasi penyimpanan kata sandi baru",
  },
  {
    FE: "/api/customer/password-change",
    BE: "/customer/password-change",
    method: "POST",
    description: "Ganti kata sandi pelanggan dengan verifikasi kata sandi lama",
  },
  {
    FE: "/api/user/password-change",
    BE: "/customer/password-change",
    method: "POST",
    description: "Ganti kata sandi pelanggan (alias)",
  },

  // -------------------------------------------------------------
  // 3. Profil Pelanggan
  // -------------------------------------------------------------
  {
    FE: "/api/user/profile",
    BE: "/customer/profile",
    method: "ALL",
    description: "Ambil (GET) dan ubah (PATCH/PUT) profil pelanggan (IDOR safe)",
  },
  {
    FE: "/api/customer/profile",
    BE: "/customer/profile",
    method: "ALL",
    description: "Ambil dan update profil pelanggan (kanonik)",
  },
  {
    FE: "/api/me",
    BE: "/customer/profile",
    method: "GET",
    description: "Data user & nextGenerateAt profil pelanggan",
  },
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

  // -------------------------------------------------------------
  // 4. Saldo Koin, Paket & Invoice Topup
  // -------------------------------------------------------------
  {
    FE: "/api/wallet",
    BE: "/customer/coin",
    method: "GET",
    description: "Cek saldo koin (available & held)",
  },
  {
    FE: "/api/wallet/ledger",
    BE: "/customer/coin/ledger",
    method: "GET",
    description: "Daftar mutasi riwayat koin pengguna",
  },
  {
    FE: "/api/catalog/generate",
    BE: "/customer/models",
    method: "GET",
    description: "Daftar model AI generator yang aktif",
  },
  {
    FE: "/api/catalog/topup",
    BE: "/customer/packages",
    method: "GET",
    description: "Daftar paket pembelian koin topup",
  },
  {
    FE: "/api/invoices",
    BE: "/invoices",
    method: "ALL",
    description: "Buat (POST) dan daftar (GET) invoice topup",
  },
  {
    FE: "/api/invoices/events",
    BE: "/invoices/events",
    method: "GET",
    description: "Server-Sent Events streaming status invoice pelanggan realtime",
  },
  {
    FE: "/api/invoices/:id",
    BE: "/invoices/:id",
    method: "GET",
    description: "Detail tagihan invoice spesifik",
  },
  {
    FE: "/api/invoices/:id/proof",
    BE: "/invoices/:id/proof",
    method: "POST",
    description: "Unggah bukti transfer pembayaran invoice",
  },
  {
    FE: "/api/invoices/:id/cancel",
    BE: "/invoices/:id/cancel",
    method: "POST",
    description: "Batalkan tagihan invoice yang belum dibayar oleh pelanggan",
  },
  {
    FE: "/api/customer/invoices/:id/cancel",
    BE: "/invoices/:id/cancel",
    method: "POST",
    description: "Batalkan tagihan invoice pelanggan (kanonik)",
  },

  // -------------------------------------------------------------
  // 5. Admin Portal
  // -------------------------------------------------------------
  {
    FE: "/api/admin/login",
    BE: "/admin/login",
    method: "POST",
    description: "Login admin dengan username & password",
  },
  {
    FE: "/api/admin/me",
    BE: "/admin/me",
    method: "GET",
    description: "Identitas sesi admin yang sedang login",
  },
  {
    FE: "/api/admin/auth/logout",
    BE: "/admin/logout",
    method: "POST",
    description: "Logout sesi admin",
  },
  {
    FE: "/api/admin/users",
    BE: "/admin/users",
    method: "GET",
    description: "Daftar seluruh pengguna terdaftar",
  },
  {
    FE: "/api/admin/users/:id",
    BE: "/admin/users/:id",
    method: "GET",
    description: "Detail profil user spesifik untuk admin",
  },
  {
    FE: "/api/admin/users/:id/activities",
    BE: "/admin/users/:id/activities",
    method: "GET",
    description: "Daftar riwayat aktivitas pelanggan (IP, ISP, OS, Lokasi, Generate, Upload, Topup) untuk admin",
  },
  {
    FE: "/api/admin/users/:id/wallet/adjust",
    BE: "/admin/topup/poin/:id",
    method: "POST",
    description: "Penyesuaian saldo poin user secara manual oleh admin",
  },
  {
    FE: "/api/admin/settings/payment",
    BE: "/admin/settings/payment",
    method: "ALL",
    description: "Ambil dan simpan pengaturan metode pembayaran (Transfer Manual & Online Gateway)",
  },
  {
    FE: "/api/admin/settings/tester-account",
    BE: "/admin/settings/tester-account",
    method: "ALL",
    description: "Ambil dan simpan konfigurasi akun testing reviewer payment gateway (Fixed OTP & Expiry)",
  },
  {
    FE: "/api/admin/settings/generate_cooldown_seconds",
    BE: "/admin/settings/generate_cooldown_seconds",
    method: "ALL",
    description: "Ambil dan simpan pengaturan jeda cooldown generate",
  },
  {
    FE: "/api/admin/models/settings",
    BE: "/admin/models/settings",
    method: "ALL",
    description: "Ambil dan simpan pengaturan model default generator",
  },
  {
    FE: "/api/admin/models",
    BE: "/admin/models",
    method: "GET",
    description: "Daftar konfigurasi model AI di admin",
  },
  {
    FE: "/api/admin/models/:id",
    BE: "/admin/model/:id",
    method: "ALL",
    description: "Ubah status aktif/nonaktif, biaya, dan mode spicy model AI",
  },
  {
    FE: "/api/admin/model/:id",
    BE: "/admin/model/:id",
    method: "ALL",
    description: "Ubah model catalog kanonik",
  },
  {
    FE: "/api/admin/jobs",
    BE: "/admin/jobs",
    method: "GET",
    description: "Daftar job generate AI untuk admin dengan pagination dan filter status/mode",
  },
  {
    FE: "/api/admin/jobs/:id",
    BE: "/admin/jobs/:id",
    method: "GET",
    description: "Detail data job generate AI spesifik untuk admin",
  },
  {
    FE: "/api/admin/jobs/:id/file",
    BE: "/admin/jobs/:id/file",
    method: "GET",
    description: "Unduh / stream biner berkas hasil render job untuk admin",
  },
  {
    FE: "/api/admin/invoices",
    BE: "/admin/invoices",
    method: "GET",
    description: "Daftar invoice pembelian koin untuk kurasi",
  },
  {
    FE: "/api/admin/invoices/events",
    BE: "/admin/invoices/events",
    method: "GET",
    description: "Server-Sent Events streaming invoice dan bukti bayar masuk realtime untuk admin",
  },
  {
    FE: "/api/admin/invoices/:id/proof",
    BE: "/admin/invoices/:id/proof",
    method: "GET",
    description: "URL bukti bayar invoice untuk admin",
  },
  {
    FE: "/api/admin/invoices/:id/file",
    BE: "/admin/invoices/:id/file",
    method: "GET",
    description: "Stream biner bukti bayar invoice",
  },
  {
    FE: "/api/admin/invoices/:id/approve",
    BE: "/admin/invoices/:id/approve",
    method: "POST",
    description: "Setujui pembayaran invoice & kreditkan poin",
  },
  {
    FE: "/api/admin/invoices/:id/reject",
    BE: "/admin/invoices/:id/reject",
    method: "POST",
    description: "Tolak invoice pembayaran",
  },
  {
    FE: "/api/admin/invoices/:id/cancel",
    BE: "/admin/invoices/:id/cancel",
    method: "POST",
    description: "Batalkan tagihan invoice oleh admin",
  },
  {
    FE: "/api/admin/invoices/:id/payment-status",
    BE: "/admin/invoices/:id/payment-status",
    method: "GET",
    description: "Cek status pembayaran Midtrans invoice oleh admin",
  },
  {
    FE: "/api/admin/notifications",
    BE: "/admin/notifications",
    method: "GET",
    description: "Jumlah dan item notifikasi pembayaran pending",
  },
  {
    FE: "/api/admin/audit",
    BE: "/admin/audit",
    method: "GET",
    description: "Riwayat log audit perubahan admin",
  },
  {
    FE: "/api/admin/packages",
    BE: "/admin/packages",
    method: "GET",
    description: "Daftar seluruh paket topup poin untuk dikonfigurasi admin",
  },
  {
    FE: "/api/admin/packages",
    BE: "/admin/packages",
    method: "POST",
    description: "Membuat paket topup baru oleh admin",
  },
  {
    FE: "/api/admin/packages/:id",
    BE: "/admin/packages/:id",
    method: "GET",
    description: "Detail paket topup poin admin",
  },
  {
    FE: "/api/admin/packages/:id",
    BE: "/admin/packages/:id",
    method: "PATCH",
    description: "Memperbarui data dan konfigurasi paket topup oleh admin",
  },
  {
    FE: "/api/admin/packages/:id",
    BE: "/admin/packages/:id",
    method: "DELETE",
    description: "Menghapus paket topup oleh admin",
  },
  {
    FE: "/api/admin/templates",
    BE: "/admin/templates",
    method: "GET",
    description: "Daftar template studio untuk dikelola admin",
  },
  {
    FE: "/api/admin/templates",
    BE: "/admin/templates",
    method: "POST",
    description: "Membuat template studio baru oleh admin",
  },
  {
    FE: "/api/admin/templates/assets",
    BE: "/admin/templates/assets",
    method: "POST",
    description: "Unggah atau impor aset gambar template oleh admin",
  },
  {
    FE: "/api/admin/templates/video-assets",
    BE: "/admin/templates/video-assets",
    method: "POST",
    description: "Unggah video preview template oleh admin (maks 50 MB)",
  },
  {
    FE: "/api/admin/templates/:id",
    BE: "/admin/templates/:id",
    method: "GET",
    description: "Detail template studio spesifik untuk admin",
  },
  {
    FE: "/api/admin/templates/:id",
    BE: "/admin/templates/:id",
    method: "PATCH",
    description: "Memperbarui data dan aset template studio oleh admin",
  },
  {
    FE: "/api/admin/templates/:id",
    BE: "/admin/templates/:id",
    method: "DELETE",
    description: "Menghapus template studio beserta asetnya oleh admin",
  },

  // -------------------------------------------------------------
  // 6. Uploads (Pelanggan & Admin)
  // -------------------------------------------------------------
  {
    FE: "/api/customer-uploads",
    BE: "/customer/uploads",
    method: "POST",
    description: "Unggah gambar referensi pelanggan (multipart/form-data)",
  },
  {
    FE: "/api/customer-uploads/:id",
    BE: "/customer/uploads/:id",
    method: "ALL",
    description: "Operasi berkas gambar spesifik pelanggan (DELETE soft delete, PATCH update alias)",
  },
  {
    FE: "/api/customer-uploads/:id/file",
    BE: "/customer/uploads/:id/file",
    method: "GET",
    description: "Stream berkas gambar upload pelanggan",
  },
  {
    FE: "/api/customer-images",
    BE: "/customer/uploads",
    method: "GET",
    description: "Daftar riwayat berkas gambar unggahan pelanggan",
  },
  {
    FE: "/api/customer-images/:id",
    BE: "/customer/uploads/:id",
    method: "ALL",
    description: "Operasi berkas gambar spesifik pelanggan (alias)",
  },
  {
    FE: "/api/customer-images/:id/file",
    BE: "/customer/uploads/:id/file",
    method: "GET",
    description: "Stream berkas gambar upload pelanggan (alias)",
  },
  {
    FE: "/api/customer/uploads",
    BE: "/customer/uploads",
    method: "ALL",
    description: "Unggah (POST) dan daftar (GET) riwayat berkas gambar pelanggan (kanonik)",
  },
  {
    FE: "/api/customer/uploads/:id",
    BE: "/customer/uploads/:id",
    method: "ALL",
    description: "Operasi berkas gambar spesifik pelanggan (DELETE soft delete, PATCH update alias)",
  },
  {
    FE: "/api/customer/uploads/:id/file",
    BE: "/customer/uploads/:id/file",
    method: "GET",
    description: "Stream berkas gambar upload pelanggan (kanonik)",
  },
  {
    FE: "/api/admin/uploads",
    BE: "/admin/uploads",
    method: "ALL",
    description: "Unggah (POST) dan daftar (GET) gambar admin",
  },
  {
    FE: "/api/admin/uploads/:id",
    BE: "/admin/uploads/:id",
    method: "ALL",
    description: "Operasi berkas gambar spesifik admin (DELETE soft delete, PATCH update alias)",
  },
  {
    FE: "/api/admin/uploads/:id/file",
    BE: "/admin/uploads/:id/file",
    method: "GET",
    description: "Stream berkas gambar upload admin",
  },
  {
    FE: "/api/admin/uploads/sync",
    BE: "/admin/uploads/sync",
    method: "POST",
    description: "Sinkronisasi berkas gambar dari object storage ke database",
  },

  // -------------------------------------------------------------
  // 7. Payment Gateway (Midtrans)
  // -------------------------------------------------------------
  {
    FE: "/api/invoices/:id/pay",
    BE: "/invoices/:id/pay",
    method: "POST",
    description: "Initiate pembayaran Midtrans Snap untuk invoice",
  },
  {
    FE: "/api/invoices/:id/payment-status",
    BE: "/invoices/:id/payment-status",
    method: "GET",
    description: "Cek status pembayaran invoice dari Midtrans",
  },
  {
    FE: "/api/invoices/:id/payment-info",
    BE: "/invoices/:id/payment-info",
    method: "GET",
    description: "Detail invoice dengan info pembayaran Midtrans",
  },
  {
    FE: "/api/payment/methods",
    BE: "/payment/methods",
    method: "GET",
    description: "Daftar metode pembayaran yang tersedia",
  },
  {
    FE: "/api/webhooks/midtrans",
    BE: "/webhooks/midtrans",
    method: "POST",
    description: "Webhook untuk menerima notifikasi dari Midtrans",
  },
  {
    FE: "/api/webhooks/xendit",
    BE: "/webhooks/xendit",
    method: "POST",
    description: "Webhook untuk menerima notifikasi dari Xendit",
  },
  {
    FE: "/api/webhook/xendit",
    BE: "/webhooks/xendit",
    method: "POST",
    description: "Webhook untuk menerima notifikasi dari Xendit (alias)",
  },
  {
    FE: "/api/webhooks/doku",
    BE: "/webhooks/doku",
    method: "POST",
    description: "Webhook untuk menerima notifikasi dari DOKU",
  },
  {
    FE: "/api/webhook/doku",
    BE: "/webhooks/doku",
    method: "POST",
    description: "Webhook untuk menerima notifikasi dari DOKU (alias)",
  },
  {
    FE: "/api/webhooks/dana",
    BE: "/webhooks/dana",
    method: "POST",
    description: "Webhook untuk menerima notifikasi dari DANA",
  },

  // -------------------------------------------------------------
  // 8. System & Health
  // -------------------------------------------------------------
  {
    FE: "/api/health",
    BE: "/api/health",
    method: "GET",
    description: "Pemeriksaan kesehatan sistem backend",
  },
] as const;

/**
 * Menerjemahkan path dari Frontend (misalnya '/api/library' atau '/api/jobs/123')
 * ke path Backend kanonik Fastify (misalnya '/customer/generated-lists' atau '/customer/generated/123').
 */
export function resolveBackendPath(fePath: string, method = "GET"): string {
  const m = method.toUpperCase();
  const q = fePath.indexOf("?");
  const search = q >= 0 ? fePath.slice(q) : "";
  let path = q >= 0 ? fePath.slice(0, q) : fePath;

  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  if (!path.startsWith("/")) path = `/${path}`;

  // 1. Cek exact match dari tabel mapping
  for (const item of API_MAPPINGS) {
    if (item.method && item.method !== "ALL" && item.method !== m) continue;
    if (item.FE === path) {
      return item.BE + search;
    }
  }

  // 2. Cek pattern parameterized (misal :id)
  // GET /api/generate/:id/events -> /customer/generated/:id/events
  const generateEventsMatch = m === "GET" ? path.match(/^\/api\/generate\/([^/]+)\/events$/) : null;
  if (generateEventsMatch) return `/customer/generated/${generateEventsMatch[1]}/events` + search;

  // GET /api/jobs/:id/events -> /customer/generated/:id/events
  const jobEventsMatch = m === "GET" ? path.match(/^\/api\/jobs\/([^/]+)\/events$/) : null;
  if (jobEventsMatch) return `/customer/generated/${jobEventsMatch[1]}/events` + search;

  // GET /api/generate/:id/file -> /customer/generated/:id/file
  const generateFileMatch = m === "GET" ? path.match(/^\/api\/generate\/([^/]+)\/file$/) : null;
  if (generateFileMatch) return `/customer/generated/${generateFileMatch[1]}/file` + search;

  // Adapter generate direct routes (Siray & Fal.ai & Image Edit & Inpaint)
  const imageEditMatch = m === "POST" ? path.match(/^\/api\/generate\/image-edit(?:\/([^/]+))?$/) : null;
  if (imageEditMatch) return (imageEditMatch[1] ? `/generate/image-edit/${imageEditMatch[1]}` : `/generate/image-edit`) + search;

  const inpaintMatch = m === "POST" ? path.match(/^\/api\/generate\/inpaint(?:\/([^/]+))?$/) : null;
  if (inpaintMatch) return (inpaintMatch[1] ? `/generate/image-edit/${inpaintMatch[1]}` : `/generate/image-edit`) + search;

  const sirayMatch = m === "POST" ? path.match(/^\/api\/generate\/siray\/([^/]+)$/) : null;
  if (sirayMatch) return `/generate/siray/${sirayMatch[1]}` + search;

  const falaiMatch = m === "POST" ? path.match(/^\/api\/generate\/falai\/([^/]+)$/) : null;
  if (falaiMatch) return `/generate/falai/${falaiMatch[1]}` + search;

  const falMatch = m === "POST" ? path.match(/^\/api\/generate\/fal\/([^/]+)$/) : null;
  if (falMatch) return `/generate/fal/${falMatch[1]}` + search;

  // GET /api/generate/:id -> /customer/generated/:id (kecuali endpoint adapter spesifik)
  const generateDetailMatch =
    m === "GET" &&
    !path.startsWith("/api/generate/siray/") &&
    !path.startsWith("/api/generate/falai/") &&
    !path.startsWith("/api/generate/fal/") &&
    !path.startsWith("/api/generate/image-edit") &&
    !path.startsWith("/api/generate/inpaint")
      ? path.match(/^\/api\/generate\/([^/]+)$/)
      : null;
  if (generateDetailMatch) return `/customer/generated/${generateDetailMatch[1]}` + search;

  // GET /api/jobs/:id/file -> /customer/generated/:id/file
  const jobFileMatch = m === "GET" ? path.match(/^\/api\/jobs\/([^/]+)\/file$/) : null;
  if (jobFileMatch) return `/customer/generated/${jobFileMatch[1]}/file` + search;

  // GET /api/jobs/:id -> /customer/generated/:id
  const jobDetailMatch = m === "GET" ? path.match(/^\/api\/jobs\/([^/]+)$/) : null;
  if (jobDetailMatch) return `/customer/generated/${jobDetailMatch[1]}` + search;

  // POST /api/admin/users/:id/wallet/adjust -> /admin/topup/poin/:id
  const adjustMatch = m === "POST" ? path.match(/^\/api\/admin\/users\/([^/]+)\/wallet\/adjust$/) : null;
  if (adjustMatch) return `/admin/topup/poin/${adjustMatch[1]}` + search;

  // PATCH /api/admin/models/:id -> /admin/model/:id
  const modelPatchMatch =
    (m === "PATCH" || m === "PUT") && path !== "/api/admin/models/settings"
      ? path.match(/^\/api\/admin\/models\/([^/]+)$/)
      : null;
  if (modelPatchMatch) return `/admin/model/${modelPatchMatch[1]}` + search;

  // GET /api/admin/users/:id -> /admin/users/:id
  const adminUserMatch = m === "GET" ? path.match(/^\/api\/admin\/users\/([^/]+)$/) : null;
  if (adminUserMatch) return `/admin/users/${adminUserMatch[1]}` + search;

  // GET /api/invoices/:id/proof -> /admin/invoices/:id/proof (atau customer)
  const invoiceProofMatch = m === "GET" ? path.match(/^\/api\/admin\/invoices\/([^/]+)\/proof$/) : null;
  if (invoiceProofMatch) return `/admin/invoices/${invoiceProofMatch[1]}/proof` + search;

  const invoiceFileMatch = m === "GET" ? path.match(/^\/api\/admin\/invoices\/([^/]+)\/file$/) : null;
  if (invoiceFileMatch) return `/admin/invoices/${invoiceFileMatch[1]}/file` + search;

  const invoiceApproveMatch = m === "POST" ? path.match(/^\/api\/admin\/invoices\/([^/]+)\/approve$/) : null;
  if (invoiceApproveMatch) return `/admin/invoices/${invoiceApproveMatch[1]}/approve` + search;

  const invoiceRejectMatch = m === "POST" ? path.match(/^\/api\/admin\/invoices\/([^/]+)\/reject$/) : null;
  if (invoiceRejectMatch) return `/admin/invoices/${invoiceRejectMatch[1]}/reject` + search;

  const invoiceCancelMatch = m === "POST" ? path.match(/^\/api\/admin\/invoices\/([^/]+)\/cancel$/) : null;
  if (invoiceCancelMatch) return `/admin/invoices/${invoiceCancelMatch[1]}/cancel` + search;

  const adminInvoicePaymentStatus = m === "GET" ? path.match(/^\/api\/admin\/invoices\/([^/]+)\/payment-status$/) : null;
  if (adminInvoicePaymentStatus) return `/admin/invoices/${adminInvoicePaymentStatus[1]}/payment-status` + search;

  // Invoices user
  const userInvoiceProof = m === "POST" ? path.match(/^\/api\/invoices\/([^/]+)\/proof$/) : null;
  if (userInvoiceProof) return `/invoices/${userInvoiceProof[1]}/proof` + search;

  const userInvoiceCancel = m === "POST" ? path.match(/^\/api\/(?:customer\/)?invoices\/([^/]+)\/cancel$/) : null;
  if (userInvoiceCancel) return `/invoices/${userInvoiceCancel[1]}/cancel` + search;

  const userInvoiceDetail = m === "GET" ? path.match(/^\/api\/invoices\/([^/]+)$/) : null;
  if (userInvoiceDetail && userInvoiceDetail[1] !== "events") return `/invoices/${userInvoiceDetail[1]}` + search;

  // Upload file streaming user & admin
  const customerUploadsFileMatch = m === "GET" ? path.match(/^\/api\/customer-uploads\/([^/]+)\/file$/) : null;
  if (customerUploadsFileMatch) return `/customer/uploads/${customerUploadsFileMatch[1]}/file` + search;

  const customerImagesFileMatch = m === "GET" ? path.match(/^\/api\/customer-images\/([^/]+)\/file$/) : null;
  if (customerImagesFileMatch) return `/customer/uploads/${customerImagesFileMatch[1]}/file` + search;

  const customerUploadFileMatch = m === "GET" ? path.match(/^\/api\/customer\/uploads\/([^/]+)\/file$/) : null;
  if (customerUploadFileMatch) return `/customer/uploads/${customerUploadFileMatch[1]}/file` + search;

  const adminUploadFileMatch = m === "GET" ? path.match(/^\/api\/admin\/uploads\/([^/]+)\/file$/) : null;
  if (adminUploadFileMatch) return `/admin/uploads/${adminUploadFileMatch[1]}/file` + search;

  // Operasi spesifik upload user (/api/customer-uploads/:id, /api/customer-images/:id, /api/customer/uploads/:id)
  const customerUploadDetailMatch = path.match(/^\/api\/(?:customer-uploads|customer-images|customer\/uploads)\/([^/]+)$/);
  if (customerUploadDetailMatch) return `/customer/uploads/${customerUploadDetailMatch[1]}` + search;

  // Templates (customer & admin)
  const templateCoverFileMatch = m === "GET" ? path.match(/^\/api\/templates\/([^/]+)\/cover$/) : null;
  if (templateCoverFileMatch) return `/customer/templates/${templateCoverFileMatch[1]}/cover` + search;

  const templateVideoFileMatch = m === "GET" ? path.match(/^\/api\/templates\/([^/]+)\/video$/) : null;
  if (templateVideoFileMatch) return `/customer/templates/${templateVideoFileMatch[1]}/video` + search;

  const templateImgFileMatch = m === "GET" ? path.match(/^\/api\/templates\/images\/([^/]+)\/file$/) : null;
  if (templateImgFileMatch) return `/customer/templates/images/${templateImgFileMatch[1]}/file` + search;

  const templateUseMatch = m === "POST" ? path.match(/^\/api\/templates\/([^/]+)\/use$/) : null;
  if (templateUseMatch) return `/customer/templates/${templateUseMatch[1]}/use` + search;

  const adminTemplateDetailMatch =
    (m === "GET" || m === "PATCH" || m === "DELETE") &&
    path !== "/api/admin/templates/assets" &&
    path !== "/api/admin/templates/video-assets"
      ? path.match(/^\/api\/admin\/templates\/([^/]+)$/)
      : null;
  if (adminTemplateDetailMatch) return `/admin/templates/${adminTemplateDetailMatch[1]}` + search;
  // Showcase & Legal CMS (TASK-20261024-LP-REVAMP)
  const showcaseMediaMatch = m === "GET" ? path.match(/^\/api\/catalog\/showcase\/([^/]+)\/media$/) : null;
  if (showcaseMediaMatch) return `/catalog/showcase/${showcaseMediaMatch[1]}/media` + search;

  const catalogLegalMatch = m === "GET" ? path.match(/^\/api\/catalog\/legal\/([^/]+)$/) : null;
  if (catalogLegalMatch) return `/catalog/legal/${catalogLegalMatch[1]}` + search;

  const adminShowcaseMatch = (m === "PATCH" || m === "DELETE" || m === "GET") ? path.match(/^\/api\/admin\/showcase\/([^/]+)$/) : null;
  if (adminShowcaseMatch) return `/admin/showcase/${adminShowcaseMatch[1]}` + search;

  const promoteJobMatch = m === "POST" ? path.match(/^\/api\/admin\/jobs\/([^/]+)\/promote-showcase$/) : null;
  if (promoteJobMatch) return `/admin/jobs/${promoteJobMatch[1]}/promote-showcase` + search;

  const adminLegalMatch = (m === "PUT" || m === "GET") ? path.match(/^\/api\/admin\/legal\/([^/]+)$/) : null;
  if (adminLegalMatch) return `/admin/legal/${adminLegalMatch[1]}` + search;

  // Fallback: strip /api jika diawali /api/
  if (path !== "/api/health" && path.startsWith("/api/")) {
    return path.slice("/api".length) + search;
  }

  return path + search;
}
