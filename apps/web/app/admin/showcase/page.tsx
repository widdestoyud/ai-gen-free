import type { Metadata } from "next";
import { AdminShowcaseView } from "@/views/admin/showcase";

export const metadata: Metadata = {
  title: "Manajemen Showcase",
  description: "Kurasi karya showcase galeri beranda satulabs.id.",
  robots: { index: false, follow: false },
};

export default function AdminShowcasePage() {
  return <AdminShowcaseView />;
}
