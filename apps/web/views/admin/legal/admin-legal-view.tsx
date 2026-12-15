"use client";

import { useState, useEffect, type FormEvent } from "react";
import {
  Stack,
  Tabs,
  Paper,
  TextInput,
  Textarea,
  Checkbox,
  Group,
  Button,
  Badge,
  Title,
  Text,
  Alert,
  Table,
  Card,
} from "@mantine/core";
import { AdminPageShell } from "../components/admin-page-shell";
import { useAdminLegal } from "@/hooks/use-admin-legal";
import { formatDateId } from "@/lib/format";
import type { LegalSlug } from "@/lib/legal";
import classes from "./legal.module.css";

export function AdminLegalView() {
  const {
    documents,
    selectedSlug,
    currentDoc,
    loading,
    saving,
    error,
    success,
    setSelectedSlug,
    updateDocument,
  } = useAdminLegal();

  const [title, setTitle] = useState("");
  const [contentId, setContentId] = useState("");
  const [contentEn, setContentEn] = useState("");
  const [changeSummary, setChangeSummary] = useState("");
  const [notifyCustomers, setNotifyCustomers] = useState(false);
  const [activeLangTab, setActiveLangTab] = useState<string | null>("id");

  useEffect(() => {
    if (currentDoc) {
      setTitle(currentDoc.title || "");
      setContentId(currentDoc.contentId || "");
      setContentEn(currentDoc.contentEn || "");
      setChangeSummary("");
      setNotifyCustomers(false);
    }
  }, [currentDoc]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !contentId.trim() || !contentEn.trim()) {
      return;
    }

    await updateDocument(selectedSlug, {
      title: title.trim(),
      contentId: contentId.trim(),
      contentEn: contentEn.trim(),
      changeSummary: changeSummary.trim(),
      notifyCustomers,
    });
  };

  return (
    <AdminPageShell title="Manajemen Klausul Legal & Kebijakan">
      <Stack gap="xl">
        <div>
          <Text size="sm" c="dimmed">
            Pusat pengelolaan klausul legal platform (/terms, /privacy, dan upload-policy). Pembaruan klausul secara otomatis menaikkan nomor versi dan dapat memicu siaran email pemberitahuan ke seluruh pelanggan aktif melalui antrean BullMQ terisolasi.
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

        {/* Slug Selector Tabs */}
        <Tabs
          value={selectedSlug}
          onChange={(val) => setSelectedSlug((val as LegalSlug) || "terms")}
        >
          <Tabs.List>
            <Tabs.Tab value="terms">
              Ketentuan Layanan (/terms)
            </Tabs.Tab>
            <Tabs.Tab value="privacy">
              Kebijakan Privasi (/privacy)
            </Tabs.Tab>
            <Tabs.Tab value="upload-policy">
              Kebijakan Unggah (Upload Policy)
            </Tabs.Tab>
          </Tabs.List>
        </Tabs>

        {/* Editor Form */}
        <Paper withBorder radius="md" p="xl" bg="var(--mantine-color-dark-8, #14171f)">
          <form onSubmit={handleSubmit}>
            <Stack gap="md">
              <Group justify="space-between" align="center">
                <div>
                  <Title order={3} size="h4" c="white">
                    Editor Dokumen: {selectedSlug.toUpperCase()}
                  </Title>
                  <Text size="xs" c="dimmed">
                    Terakhir diterbitkan:{" "}
                    {currentDoc?.publishedAt
                      ? formatDateId(currentDoc.publishedAt)
                      : "—"}
                  </Text>
                </div>
                <Badge variant="filled" color="blue" size="lg">
                  Versi Aktif: v{currentDoc?.version ?? 1}
                </Badge>
              </Group>

              <TextInput
                label="Judul Dokumen"
                value={title}
                onChange={(e) => setTitle(e.currentTarget.value)}
                required
                disabled={saving || loading}
              />

              {/* Language Tabs for Content */}
              <Tabs value={activeLangTab} onChange={setActiveLangTab}>
                <Tabs.List mb="xs">
                  <Tabs.Tab value="id">Bahasa Indonesia (Wajib)</Tabs.Tab>
                  <Tabs.Tab value="en">English (Wajib)</Tabs.Tab>
                </Tabs.List>

                <Tabs.Panel value="id">
                  <Textarea
                    label="Isi Klausul (Bahasa Indonesia)"
                    description="Format teks dengan baris baru atau Markdown sederhana"
                    value={contentId}
                    onChange={(e) => setContentId(e.currentTarget.value)}
                    minRows={12}
                    autosize
                    required
                    disabled={saving || loading}
                  />
                </Tabs.Panel>

                <Tabs.Panel value="en">
                  <Textarea
                    label="Isi Klausul (English)"
                    description="English legal clause translation"
                    value={contentEn}
                    onChange={(e) => setContentEn(e.currentTarget.value)}
                    minRows={12}
                    autosize
                    required
                    disabled={saving || loading}
                  />
                </Tabs.Panel>
              </Tabs>

              <TextInput
                label="Ringkasan Perubahan (Change Summary)"
                placeholder="Contoh: Pembaruan klausul retensi media 14 hari dan sistem Sparks"
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.currentTarget.value)}
                disabled={saving || loading}
              />

              <Card withBorder radius="sm" p="sm" bg="rgba(56, 189, 248, 0.05)">
                <Checkbox
                  label="Beritahu Pelanggan via Email (BullMQ legal-notify)"
                  description="Centang opsi ini jika perubahan bersifat material. Worker akan mengirimkan email pemberitahuan ke seluruh pelanggan aktif secara bertahap (rate-limited batch) tanpa membebani antrean generate."
                  checked={notifyCustomers}
                  onChange={(e) => setNotifyCustomers(e.currentTarget.checked)}
                  disabled={saving || loading}
                />
              </Card>

              <Group justify="flex-end" gap="sm" mt="md">
                <Button
                  type="submit"
                  variant="gradient"
                  gradient={{ from: "#3b82f6", to: "#8b5cf6", deg: 135 }}
                  loading={saving}
                  disabled={loading}
                  size="md"
                >
                  Simpan &amp; Terbitkan Versi Baru
                </Button>
              </Group>
            </Stack>
          </form>
        </Paper>

        {/* Broadcast History Table */}
        {currentDoc?.broadcastJobs && currentDoc.broadcastJobs.length > 0 && (
          <Paper withBorder radius="md" p="md" bg="var(--mantine-color-dark-8, #14171f)">
            <Title order={4} size="h5" c="white" mb="sm">
              Riwayat Notifikasi Email (Broadcast Jobs)
            </Title>
            <Table className={classes.historyTable}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Versi</Table.Th>
                  <Table.Th>Waktu Terbit</Table.Th>
                  <Table.Th>Ringkasan Perubahan</Table.Th>
                  <Table.Th>Status Siaran</Table.Th>
                  <Table.Th>Penerima</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {currentDoc.broadcastJobs.map((job) => (
                  <Table.Tr key={job.id}>
                    <Table.Td>
                      <Badge variant="outline" size="sm">
                        v{job.version}
                      </Badge>
                    </Table.Td>
                    <Table.Td>{formatDateId(job.createdAt)}</Table.Td>
                    <Table.Td className={classes.preWrapText}>
                      {job.changeSummary || "—"}
                    </Table.Td>
                    <Table.Td>
                      <Badge
                        variant="light"
                        color={
                          job.status === "completed"
                            ? "teal"
                            : job.status === "running"
                              ? "blue"
                              : job.status === "failed"
                                ? "red"
                                : "yellow"
                        }
                        size="sm"
                      >
                        {job.status.toUpperCase()}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      {job.sentCount} / {job.totalRecipients || "—"}
                      {job.failedCount > 0 && ` (${job.failedCount} gagal)`}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Paper>
        )}
      </Stack>
    </AdminPageShell>
  );
}
