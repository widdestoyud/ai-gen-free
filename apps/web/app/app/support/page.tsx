import type { Metadata } from "next";
import { SupportPageView } from "@/views/app/support";

export const metadata: Metadata = {
  title: "Bantuan & Pengaduan - satulabs.id",
  description: "Pusat bantuan dan pengaduan resmi pelanggan SatuLabs.",
  robots: { index: false, follow: false },
};

export default function AppSupportPage() {
  return <SupportPageView />;
}
