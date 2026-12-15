"use client";

import { useState, useEffect, useCallback } from "react";
import { requestJson } from "@/lib/api";
import type { PublicShowcaseItem } from "@/lib/showcase";

export interface AdminShowcaseItem extends PublicShowcaseItem {
  isActive: boolean;
  sourceJobId?: string | null;
  updatedAt: string;
}

export interface AdminShowcaseListResponse {
  items: AdminShowcaseItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export const CANONICAL_MODELS = [
  { value: "t2i-standard", label: "Model Gambar Standar (t2i-standard)" },
  { value: "i2i-standard", label: "Model Gambar-ke-Gambar (i2i-standard)" },
  { value: "video-standard", label: "Model Video Standar (video-standard)" },
  { value: "image-upscale", label: "Model Resolusi Tinggi (image-upscale)" },
  { value: "image-inpaint", label: "Model Edit Bagian (image-inpaint)" },
] as const;

export const ASPECT_RATIO_OPTIONS = [
  { value: "1:1", label: "1:1 (Persegi)" },
  { value: "3:2", label: "3:2 (Landscape)" },
  { value: "2:3", label: "2:3 (Portrait)" },
  { value: "16:9", label: "16:9 (Sinematik)" },
  { value: "9:16", label: "9:16 (Reels/TikTok)" },
] as const;

const UPSTREAM_VENDOR_REGEX =
  /\b(siray|fal\.?ai|flux|seedance|wan2?\.\d|qwen|bytedance|alibaba|openai|midjourney|dall-?e)\b/i;

export function validateAntiVendorText(text: string): string | null {
  if (UPSTREAM_VENDOR_REGEX.test(text)) {
    return "Teks tidak boleh memuat nama provider upstream (Siray, Fal.ai, Flux, Seedance, Wan, Qwen, ByteDance, OpenAI, dll.)";
  }
  return null;
}

export function useAdminShowcase(initialParams?: {
  page?: number;
  limit?: number;
  type?: string;
  isActive?: string;
  q?: string;
}) {
  const [items, setItems] = useState<AdminShowcaseItem[]>([]);
  const [page, setPage] = useState(initialParams?.page || 1);
  const [limit, setLimit] = useState(initialParams?.limit || 10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [typeFilter, setTypeFilter] = useState<string>(initialParams?.type || "all");
  const [activeFilter, setActiveFilter] = useState<string>(initialParams?.isActive || "all");
  const [searchQuery, setSearchQuery] = useState(initialParams?.q || "");

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", String(limit));
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (activeFilter !== "all") params.set("isActive", activeFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());

      const res = await requestJson<AdminShowcaseListResponse>(`/api/admin/showcase?${params.toString()}`);
      if (!res.ok) {
        setError(res.message || "Gagal memuat daftar showcase");
        return;
      }
      setItems(res.data?.items || []);
      if (res.data?.pagination) {
        setTotal(res.data.pagination.total);
        setTotalPages(res.data.pagination.totalPages);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan koneksi");
    } finally {
      setLoading(false);
    }
  }, [page, limit, typeFilter, activeFilter, searchQuery]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const toggleActive = useCallback(async (item: AdminShowcaseItem) => {
    setSaving(true);
    setError(null);
    try {
      const res = await requestJson<{ item: AdminShowcaseItem }>(`/api/admin/showcase/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      if (!res.ok) {
        setError(res.message || "Gagal mengubah status aktif");
        return;
      }
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, isActive: !item.isActive } : i))
      );
      setSuccess(`Status karya '${item.title}' diperbarui.`);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setSaving(false);
    }
  }, []);

  const createShowcase = useCallback(
    async (payload: {
      title: string;
      author?: string;
      prompt: string;
      modelId: string;
      aspectRatio?: string;
      mediaType?: "image" | "video";
      thumbnailUrl?: string;
      previewVideoUrl?: string;
      estimatedSparks?: number;
      sortOrder?: number;
      isActive?: boolean;
    }) => {
      // Validasi anti vendor
      const vendorErr =
        validateAntiVendorText(payload.title) ||
        validateAntiVendorText(payload.prompt) ||
        validateAntiVendorText(payload.author || "");
      if (vendorErr) {
        setError(vendorErr);
        return false;
      }

      setSaving(true);
      setError(null);
      try {
        const res = await requestJson<{ item: AdminShowcaseItem }>("/api/admin/showcase", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          setError(res.message || "Gagal menambahkan showcase");
          return false;
        }
        setSuccess("Item showcase baru berhasil ditambahkan!");
        setTimeout(() => setSuccess(null), 3000);
        fetchItems();
        return true;
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [fetchItems]
  );

  const updateShowcase = useCallback(
    async (
      id: string,
      payload: {
        title?: string;
        author?: string;
        prompt?: string;
        modelId?: string;
        aspectRatio?: string;
        sortOrder?: number;
        isActive?: boolean;
        estimatedSparks?: number;
      }
    ) => {
      if (payload.title) {
        const vendorErr = validateAntiVendorText(payload.title);
        if (vendorErr) {
          setError(vendorErr);
          return false;
        }
      }
      if (payload.prompt) {
        const vendorErr = validateAntiVendorText(payload.prompt);
        if (vendorErr) {
          setError(vendorErr);
          return false;
        }
      }

      setSaving(true);
      setError(null);
      try {
        const res = await requestJson<{ item: AdminShowcaseItem }>(`/api/admin/showcase/${id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          setError(res.message || "Gagal memperbarui showcase");
          return false;
        }
        setSuccess("Item showcase berhasil diperbarui!");
        setTimeout(() => setSuccess(null), 3000);
        fetchItems();
        return true;
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [fetchItems]
  );

  const deleteShowcase = useCallback(
    async (id: string) => {
      setSaving(true);
      setError(null);
      try {
        const res = await requestJson<{ ok: boolean }>(`/api/admin/showcase/${id}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          setError(res.message || "Gagal menghapus showcase");
          return false;
        }
        setSuccess("Item showcase berhasil dihapus.");
        setTimeout(() => setSuccess(null), 3000);
        fetchItems();
        return true;
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [fetchItems]
  );

  return {
    items,
    page,
    limit,
    total,
    totalPages,
    typeFilter,
    activeFilter,
    searchQuery,
    loading,
    saving,
    error,
    success,
    setPage,
    setLimit,
    setTypeFilter,
    setActiveFilter,
    setSearchQuery,
    fetchItems,
    toggleActive,
    createShowcase,
    updateShowcase,
    deleteShowcase,
  };
}
