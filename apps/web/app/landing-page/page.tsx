import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { loadCustomerProfile, loadPublicPackages } from "@/lib/server-api";
import { LandingPageView } from "@/views/landing";

export const metadata: Metadata = {
  title: "Berkreasi Tanpa Batas",
  description:
    "Ciptakan materi visual dan video sinematik sekelas studio profesional dalam bahasa alami sehari-hari tanpa kartu kredit internasional.",
};

export const dynamic = "force-dynamic";

const softwareApplicationJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "satulabs.id",
  operatingSystem: "Web",
  applicationCategory: "MultimediaApplication",
  description:
    "Platform kreasi gambar, video sinematik, dan peningkatan resolusi ultra-tinggi untuk kreator, agensi, dan bisnis modern.",
  offers: {
    "@type": "AggregateOffer",
    priceCurrency: "IDR",
    lowPrice: "49000",
    offerCount: "4",
  },
  aggregateRating: {
    "@type": "AggregateRating",
    ratingValue: "4.9",
    ratingCount: "1250",
  },
};

const faqPageJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "Apa itu satulabs.id dan fitur apa saja yang tersedia?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "satulabs.id adalah studio AI generatif terpadu yang memungkinkan kamu membuat gambar komersial beresolusi ultra-HD 4K, video sinematik dinamis 60fps dengan kontrol kamera halus, dan visual karakter digital dari prompt deskripsi sederhana. Semua kebutuhan produksi visual tersedia dalam satu tempat tanpa perlu instalasi perangkat lunak tambahan.",
      },
    },
    {
      "@type": "Question",
      name: "Bagaimana cara mulai menggunakan platform ini?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Daftarkan akun dengan email kamu, verifikasi kode OTP singkat, lalu pilih paket sparks awal yang kamu butuhkan (mulai dari Rp 49.000). Saldo sparks langsung aktif dan bisa langsung digunakan untuk membuat gambar atau video.",
      },
    },
    {
      "@type": "Question",
      name: "Apakah ada biaya langganan bulanan otomatis (recurring billing)?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Sama sekali tidak ada. Platform kami menerapkan sistem pay-as-you-go murni. Kamu hanya membeli saldo sparks saat kamu butuh, tanpa langganan kartu kredit otomatis atau tagihan tak terduga di akhir bulan.",
      },
    },
    {
      "@type": "Question",
      name: "Metode pembayaran apa saja yang didukung?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Kamu bisa membayar dengan sangat mudah menggunakan metode pembayaran lokal instan terlengkap: QRIS (GoPay, OVO, Dana, LinkAja, ShopeePay), transfer bank / Virtual Account (BCA, Mandiri, BRI, BNI), dan dompet digital.",
      },
    },
    {
      "@type": "Question",
      name: "Apakah sparks saya bisa hangus jika tidak segera digunakan?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Tidak. Sparks yang sudah kamu beli tersimpan aman di akunmu dan berlaku selamanya tanpa batas waktu kedaluwarsa.",
      },
    },
    {
      "@type": "Question",
      name: "Bagaimana jika proses pembuatan visual gagal di tengah jalan?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Saldo sparks-mu bergaransi aman 100%. Kami menerapkan sistem proteksi saldo, di mana sparks hanya akan terpotong jika hasil karya sukses selesai diproses. Jika terjadi kendala sistem atau antrean server, sparks otomatis dikembalikan seutuhnya ke akunmu.",
      },
    },
    {
      "@type": "Question",
      name: "Apakah hasil karya saya bersifat privat atau dipublikasikan?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "100% privat. Semua gambar dan video yang kamu buat tersimpan di Galeri privat akunmu selama 14 hari dan hanya bisa diakses serta diunduh oleh kamu sendiri. Karya kamu tidak dipajang di galeri publik.",
      },
    },
  ],
};

export default async function LandingRoutePage() {
  const session = await auth();
  if (session?.user) {
    const profile = await loadCustomerProfile();
    if (profile?.user) {
      redirect("/app/generate");
    }
  }

  const packages = await loadPublicPackages();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApplicationJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPageJsonLd) }}
      />
      <LandingPageView packages={packages} />
    </>
  );
}
