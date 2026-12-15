"use client";

import { useState } from "react";
import {
  Stack,
  Group,
  TextInput,
  Select,
  Button,
  Alert,
  Text,
  Modal,
} from "@mantine/core";
import { AdminPageShell } from "../components/admin-page-shell";
import { ShowcaseTable } from "./components/showcase-table";
import { ShowcaseFormModal } from "./components/showcase-form-modal";
import {
  useAdminShowcase,
  type AdminShowcaseItem,
} from "@/hooks/use-admin-showcase";

export function AdminShowcaseView() {
  const {
    items,
    page,
    totalPages,
    total,
    typeFilter,
    activeFilter,
    searchQuery,
    loading,
    saving,
    error,
    success,
    setPage,
    setTypeFilter,
    setActiveFilter,
    setSearchQuery,
    toggleActive,
    createShowcase,
    updateShowcase,
    deleteShowcase,
  } = useAdminShowcase();

  const [formOpened, setFormOpened] = useState(false);
  const [editingItem, setEditingItem] = useState<AdminShowcaseItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<AdminShowcaseItem | null>(null);

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormOpened(true);
  };

  const handleOpenEdit = (item: AdminShowcaseItem) => {
    setEditingItem(item);
    setFormOpened(true);
  };

  const handleFormSubmit = async (data: {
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
  }) => {
    if (editingItem) {
      return await updateShowcase(editingItem.id, data);
    }
    return await createShowcase(data);
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    const ok = await deleteShowcase(deletingItem.id);
    if (ok) {
      setDeletingItem(null);
    }
  };

  return (
    <AdminPageShell title="Manajemen Showcase Galeri Beranda">
      <Stack gap="lg">
        <div>
          <Text size="sm" c="dimmed">
            Kelola karya yang ditampilkan pada Galeri Inspirasi beranda (/ dan /landing-page). Semua gambar wajib dioptimalkan ke format AVIF ≤ 22 KB untuk menjaga anggaran performa Sub-500KB.
          </Text>
        </div>

        {error && (
          <Alert color="red" title="Perhatian" withCloseButton onClose={() => {}}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert color="teal" title="Berhasil" withCloseButton onClose={() => {}}>
            {success}
          </Alert>
        )}

        {/* Filter & Action Toolbar */}
        <Group justify="space-between" align="flex-end" wrap="wrap">
          <Group gap="sm" wrap="wrap">
            <TextInput
              placeholder="Cari judul atau prompt..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.currentTarget.value)}
              size="sm"
              w={{ base: "100%", sm: 240 }}
            />
            <Select
              placeholder="Tipe Media"
              value={typeFilter}
              onChange={(val) => setTypeFilter(val || "all")}
              data={[
                { value: "all", label: "Semua Tipe" },
                { value: "image", label: "Gambar" },
                { value: "video", label: "Video" },
              ]}
              size="sm"
              w={{ base: "100%", sm: 140 }}
            />
            <Select
              placeholder="Status Aktif"
              value={activeFilter}
              onChange={(val) => setActiveFilter(val || "all")}
              data={[
                { value: "all", label: "Semua Status" },
                { value: "true", label: "Hanya Aktif" },
                { value: "false", label: "Hanya Nonaktif" },
              ]}
              size="sm"
              w={{ base: "100%", sm: 150 }}
            />
          </Group>

          <Button
            variant="gradient"
            gradient={{ from: "#3b82f6", to: "#8b5cf6", deg: 135 }}
            size="sm"
            onClick={handleOpenAdd}
          >
            + Tambah Karya Showcase
          </Button>
        </Group>

        {/* Showcase Table */}
        <ShowcaseTable
          items={items}
          page={page}
          totalPages={totalPages}
          total={total}
          onPageChange={setPage}
          onEdit={handleOpenEdit}
          onDelete={(item) => setDeletingItem(item)}
          onToggleActive={toggleActive}
          loading={loading}
        />

        {/* Add/Edit Modal */}
        <ShowcaseFormModal
          opened={formOpened}
          onClose={() => setFormOpened(false)}
          onSubmit={handleFormSubmit}
          initialData={editingItem}
          saving={saving}
        />

        {/* Delete Confirmation Modal */}
        <Modal
          opened={Boolean(deletingItem)}
          onClose={() => setDeletingItem(null)}
          title="Hapus Item Showcase"
          centered
          size="sm"
        >
          <Stack gap="md">
            <Text size="sm">
              Apakah Anda yakin ingin menghapus karya <strong>{deletingItem?.title}</strong> dari galeri showcase? Tindakan ini tidak dapat dibatalkan.
            </Text>
            <Group justify="flex-end" gap="sm">
              <Button
                variant="default"
                size="sm"
                onClick={() => setDeletingItem(null)}
                disabled={saving}
              >
                Batal
              </Button>
              <Button
                color="red"
                size="sm"
                onClick={handleConfirmDelete}
                loading={saving}
              >
                Hapus Permanen
              </Button>
            </Group>
          </Stack>
        </Modal>
      </Stack>
    </AdminPageShell>
  );
}
