"use client";

import { useState, useEffect, type FormEvent } from "react";
import {
  Modal,
  Stack,
  TextInput,
  Textarea,
  Select,
  NumberInput,
  Checkbox,
  Group,
  Button,
  Alert,
} from "@mantine/core";
import {
  CANONICAL_MODELS,
  ASPECT_RATIO_OPTIONS,
  validateAntiVendorText,
  type AdminShowcaseItem,
} from "@/hooks/use-admin-showcase";

export interface ShowcaseFormModalProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    author: string;
    prompt: string;
    modelId: string;
    aspectRatio: string;
    mediaType: "image" | "video";
    thumbnailUrl: string;
    previewVideoUrl?: string;
    estimatedSparks: number;
    sortOrder: number;
    isActive: boolean;
  }) => Promise<boolean>;
  initialData?: AdminShowcaseItem | null;
  saving?: boolean;
}

export function ShowcaseFormModal({
  opened,
  onClose,
  onSubmit,
  initialData,
  saving = false,
}: ShowcaseFormModalProps) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("Satulabs Studio");
  const [prompt, setPrompt] = useState("");
  const [modelId, setModelId] = useState<string>("t2i-standard");
  const [aspectRatio, setAspectRatio] = useState<string>("3:2");
  const [mediaType, setMediaType] = useState<"image" | "video">("image");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [previewVideoUrl, setPreviewVideoUrl] = useState("");
  const [estimatedSparks, setEstimatedSparks] = useState<number>(10);
  const [sortOrder, setSortOrder] = useState<number>(0);
  const [isActive, setIsActive] = useState(true);
  const [clientError, setClientError] = useState<string | null>(null);

  useEffect(() => {
    if (initialData) {
      setTitle(initialData.title || "");
      setAuthor(initialData.author || "Satulabs Studio");
      setPrompt(initialData.prompt || "");
      setModelId(initialData.modelId || "t2i-standard");
      setAspectRatio(initialData.aspectRatio || "3:2");
      setMediaType(initialData.mediaType || "image");
      setThumbnailUrl(initialData.thumbnailUrl || "");
      setPreviewVideoUrl(initialData.previewVideoUrl || "");
      setEstimatedSparks(initialData.estimatedSparks || 10);
      setSortOrder(initialData.sortOrder || 0);
      setIsActive(initialData.isActive !== false);
    } else {
      setTitle("");
      setAuthor("Satulabs Studio");
      setPrompt("");
      setModelId("t2i-standard");
      setAspectRatio("3:2");
      setMediaType("image");
      setThumbnailUrl("");
      setPreviewVideoUrl("");
      setEstimatedSparks(10);
      setSortOrder(0);
      setIsActive(true);
    }
    setClientError(null);
  }, [initialData, opened]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setClientError(null);

    const vendorErr =
      validateAntiVendorText(title) ||
      validateAntiVendorText(prompt) ||
      validateAntiVendorText(author);
    if (vendorErr) {
      setClientError(vendorErr);
      return;
    }

    if (!thumbnailUrl.trim()) {
      setClientError("URL thumbnail gambar (AVIF) wajib diisi");
      return;
    }

    const ok = await onSubmit({
      title: title.trim(),
      author: author.trim() || "Satulabs Studio",
      prompt: prompt.trim(),
      modelId,
      aspectRatio,
      mediaType,
      thumbnailUrl: thumbnailUrl.trim(),
      previewVideoUrl: previewVideoUrl.trim() || undefined,
      estimatedSparks: Number(estimatedSparks) || 10,
      sortOrder: Number(sortOrder) || 0,
      isActive,
    });

    if (ok) {
      onClose();
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={initialData ? "Ubah Karya Showcase" : "Tambah Karya Showcase Baru"}
      size="lg"
      centered
    >
      <form onSubmit={handleSubmit}>
        <Stack gap="md">
          {clientError && (
            <Alert color="red" title="Validasi Gagal">
              {clientError}
            </Alert>
          )}

          <TextInput
            label="Judul Karya"
            placeholder="Contoh: Cyberpunk Neon Portrait"
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
            required
            disabled={saving}
          />

          <TextInput
            label="Nama Kreator (Author)"
            placeholder="Satulabs Studio"
            value={author}
            onChange={(e) => setAuthor(e.currentTarget.value)}
            disabled={saving}
          />

          <Group grow>
            <Select
              label="Tipe Media"
              value={mediaType}
              onChange={(val) => setMediaType((val as "image" | "video") || "image")}
              data={[
                { value: "image", label: "Gambar (Image)" },
                { value: "video", label: "Video" },
              ]}
              disabled={saving}
            />
            <Select
              label="Model Kanonik"
              value={modelId}
              onChange={(val) => setModelId(val || "t2i-standard")}
              data={CANONICAL_MODELS as unknown as { value: string; label: string }[]}
              disabled={saving}
            />
          </Group>

          <Group grow>
            <Select
              label="Rasio Aspek"
              value={aspectRatio}
              onChange={(val) => setAspectRatio(val || "3:2")}
              data={ASPECT_RATIO_OPTIONS as unknown as { value: string; label: string }[]}
              disabled={saving}
            />
            <NumberInput
              label="Estimasi Biaya (Sparks)"
              value={estimatedSparks}
              onChange={(val) => setEstimatedSparks(Number(val) || 10)}
              min={1}
              max={1000}
              disabled={saving}
            />
            <NumberInput
              label="Urutan Tampil (sortOrder)"
              value={sortOrder}
              onChange={(val) => setSortOrder(Number(val) || 0)}
              min={0}
              disabled={saving}
            />
          </Group>

          <TextInput
            label="URL / Path Thumbnail (AVIF ≤ 22 KB)"
            placeholder="/lumina/lumina-punk.avif atau /catalog/showcase/:id/media"
            value={thumbnailUrl}
            onChange={(e) => setThumbnailUrl(e.currentTarget.value)}
            required
            disabled={saving}
          />

          {mediaType === "video" && (
            <TextInput
              label="URL / Path Pratinjau Video (WebM ≤ 120 KB)"
              placeholder="/dreamina/video-sd25-1.webm atau /catalog/showcase/:id/media?type=preview"
              value={previewVideoUrl}
              onChange={(e) => setPreviewVideoUrl(e.currentTarget.value)}
              disabled={saving}
            />
          )}

          <Textarea
            label="Deskripsi Prompt Lengkap"
            placeholder="Tuliskan deskripsi prompt yang menghasilkan karya ini..."
            value={prompt}
            onChange={(e) => setPrompt(e.currentTarget.value)}
            rows={4}
            required
            disabled={saving}
          />

          <Checkbox
            label="Tampilkan di Galeri Publik (isActive)"
            checked={isActive}
            onChange={(e) => setIsActive(e.currentTarget.checked)}
            disabled={saving}
          />

          <Group justify="flex-end" gap="sm" mt="sm">
            <Button
              variant="default"
              onClick={onClose}
              disabled={saving}
              size="sm"
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="gradient"
              gradient={{ from: "#3b82f6", to: "#8b5cf6", deg: 135 }}
              loading={saving}
              size="sm"
            >
              {initialData ? "Simpan Perubahan" : "Terbitkan ke Galeri"}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
