"use client";

import { useState, useEffect, useCallback } from "react";
import { requestJson } from "@/lib/api";
import type { AdminLegalDocumentWithJobs, LegalSlug } from "@/lib/legal";

export function useAdminLegal() {
  const [documents, setDocuments] = useState<AdminLegalDocumentWithJobs[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<LegalSlug>("terms");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await requestJson<{ documents: AdminLegalDocumentWithJobs[] }>("/api/admin/legal");
      if (!res.ok) {
        setError(res.message || "Gagal memuat dokumen legal");
        return;
      }
      setDocuments(res.data?.documents || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan koneksi");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const updateDocument = useCallback(
    async (
      slug: LegalSlug,
      payload: {
        title: string;
        contentId: string;
        contentEn: string;
        changeSummary: string;
        notifyCustomers: boolean;
      }
    ) => {
      setSaving(true);
      setError(null);
      setSuccess(null);
      try {
        const res = await requestJson<{ document: AdminLegalDocumentWithJobs }>(`/api/admin/legal/${slug}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          setError(res.message || "Gagal memperbarui dokumen legal");
          return false;
        }

        setSuccess(
          payload.notifyCustomers
            ? `Klausul '${slug}' berhasil diperbarui dan antrean notifikasi email pelanggan telah dijadwalkan!`
            : `Klausul '${slug}' berhasil diperbarui!`
        );
        setTimeout(() => setSuccess(null), 4000);
        fetchDocuments();
        return true;
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [fetchDocuments]
  );

  const currentDoc = documents.find((d) => d.slug === selectedSlug) || null;

  return {
    documents,
    selectedSlug,
    currentDoc,
    loading,
    saving,
    error,
    success,
    setSelectedSlug,
    fetchDocuments,
    updateDocument,
  };
}
