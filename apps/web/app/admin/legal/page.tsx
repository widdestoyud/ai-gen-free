import type { Metadata } from "next";
import { AdminLegalView } from "@/views/admin/legal";

export const metadata: Metadata = {
  title: "Manajemen Dokumen Legal",
  description: "Pengelolaan klausul legal dan siaran pembaruan satulabs.id.",
  robots: { index: false, follow: false },
};

export default function AdminLegalPage() {
  return <AdminLegalView />;
}
