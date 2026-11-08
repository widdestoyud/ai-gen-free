"use client";

import {
  Table,
  Badge,
  Button,
  Group,
  Text,
  Pagination,
  Paper,
  Stack,
} from "@mantine/core";
import { formatCanonicalModelLabel } from "@/lib/showcase";
import type { AdminShowcaseItem } from "@/hooks/use-admin-showcase";
import { ResponsiveTable } from "@/components/responsive-table";
import { EmptyState } from "@/components/empty-state";
import classes from "../showcase.module.css";

export interface ShowcaseTableProps {
  items: AdminShowcaseItem[];
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (newPage: number) => void;
  onEdit: (item: AdminShowcaseItem) => void;
  onDelete: (item: AdminShowcaseItem) => void;
  onToggleActive: (item: AdminShowcaseItem) => void;
  loading?: boolean;
}

export function ShowcaseTable({
  items,
  page,
  totalPages,
  total,
  onPageChange,
  onEdit,
  onDelete,
  onToggleActive,
  loading = false,
}: ShowcaseTableProps) {
  if (items.length === 0 && !loading) {
    return (
      <EmptyState>
        <Stack align="center" gap="xs">
          <Text fw={600} size="md">
            Belum ada item showcase
          </Text>
          <Text c="dimmed" size="sm" ta="center">
            Belum ada karya galeri inspirasi yang terdaftar. Tambahkan karya baru atau promosikan dari daftar tugas.
          </Text>
        </Stack>
      </EmptyState>
    );
  }

  return (
    <Paper withBorder radius="md" p="md" bg="var(--mantine-color-dark-8, #14171f)">
      <ResponsiveTable<AdminShowcaseItem>
        data={items}
        renderHeader={() => (
          <Table.Tr>
            <Table.Th>Pratinjau</Table.Th>
            <Table.Th>Karya &amp; Kreator</Table.Th>
            <Table.Th>Tipe &amp; Model</Table.Th>
            <Table.Th>Rasio &amp; Biaya</Table.Th>
            <Table.Th>Urutan</Table.Th>
            <Table.Th>Status Aktif</Table.Th>
            <Table.Th className={classes.alignRight}>Aksi</Table.Th>
          </Table.Tr>
        )}
        renderRow={(item) => (
          <Table.Tr key={item.id}>
            <Table.Td>
              <img
                src={item.thumbnailUrl}
                alt={item.title}
                width={56}
                height={40}
                className={classes.thumbImg}
              />
            </Table.Td>
            <Table.Td>
              <Text fw={600} size="sm">
                {item.title}
              </Text>
              <Text size="xs" c="dimmed">
                Oleh: {item.author || "Satulabs Studio"}
              </Text>
            </Table.Td>
            <Table.Td>
              <Group gap={6}>
                <Badge
                  variant="light"
                  color={item.mediaType === "video" ? "cyan" : "teal"}
                  size="xs"
                >
                  {item.mediaType.toUpperCase()}
                </Badge>
                <Badge variant="outline" color="blue" size="xs">
                  {formatCanonicalModelLabel(item.modelId)}
                </Badge>
              </Group>
            </Table.Td>
            <Table.Td>
              <Text size="xs">
                {item.aspectRatio} · {item.estimatedSparks} Sparks
              </Text>
            </Table.Td>
            <Table.Td>
              <Badge variant="default" size="xs">
                #{item.sortOrder}
              </Badge>
            </Table.Td>
            <Table.Td>
              <Badge
                variant={item.isActive ? "filled" : "light"}
                color={item.isActive ? "teal" : "gray"}
                size="sm"
                className={classes.pointerBadge}
                onClick={() => onToggleActive(item)}
              >
                {item.isActive ? "Aktif" : "Nonaktif"}
              </Badge>
            </Table.Td>
            <Table.Td className={classes.alignRight}>
              <Group gap={6} justify="flex-end">
                <Button
                  variant="light"
                  size="xs"
                  onClick={() => onEdit(item)}
                >
                  Ubah
                </Button>
                <Button
                  variant="subtle"
                  color="red"
                  size="xs"
                  onClick={() => onDelete(item)}
                >
                  Hapus
                </Button>
              </Group>
            </Table.Td>
          </Table.Tr>
        )}
        renderMobileCard={(item) => (
          <Paper key={item.id} p="sm" withBorder radius="sm" mb="xs">
            <Group justify="space-between" mb="xs">
              <Group gap="xs">
                <img
                  src={item.thumbnailUrl}
                  alt={item.title}
                  width={48}
                  height={36}
                  className={classes.mobileThumbImg}
                />
                <div>
                  <Text fw={600} size="sm">
                    {item.title}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {item.author}
                  </Text>
                </div>
              </Group>
              <Badge
                variant={item.isActive ? "filled" : "light"}
                color={item.isActive ? "teal" : "gray"}
                size="xs"
                className={classes.pointerBadge}
                onClick={() => onToggleActive(item)}
              >
                {item.isActive ? "Aktif" : "Nonaktif"}
              </Badge>
            </Group>
            <Group justify="space-between" mt="xs">
              <Text size="xs" c="dimmed">
                {item.mediaType.toUpperCase()} · #{item.sortOrder}
              </Text>
              <Group gap={6}>
                <Button variant="light" size="xs" onClick={() => onEdit(item)}>
                  Ubah
                </Button>
                <Button variant="subtle" color="red" size="xs" onClick={() => onDelete(item)}>
                  Hapus
                </Button>
              </Group>
            </Group>
          </Paper>
        )}
      />

      {totalPages > 1 && (
        <Group justify="space-between" align="center" mt="md">
          <Text size="xs" c="dimmed">
            Total {total} karya showcase
          </Text>
          <Pagination
            size="sm"
            total={totalPages}
            value={page}
            onChange={onPageChange}
          />
        </Group>
      )}
    </Paper>
  );
}
