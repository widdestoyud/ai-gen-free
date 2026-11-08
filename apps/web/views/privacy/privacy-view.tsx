"use client";

import { useEffect, useState } from "react";
import {
  Container,
  Stack,
  Title,
  Text,
  Paper,
  Button,
  Group,
  Divider,
  Badge,
  List,
} from "@mantine/core";
import Link from "next/link";
import { requestJson } from "@/lib/api";
import type { LegalDocumentDto } from "@/lib/legal";
import { formatDateId } from "@/lib/format";
import classes from "./privacy.module.css";

export function PrivacyPageView() {
  const [doc, setDoc] = useState<LegalDocumentDto | null>(null);

  useEffect(() => {
    let active = true;
    requestJson<LegalDocumentDto>("/api/catalog/legal/privacy")
      .then((res) => {
        if (active && res.ok && res.data) {
          setDoc(res.data);
        }
      })
      .catch(() => {
        // Fallback to static text
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Container size="md" py={60}>
      <Stack gap="xl">
        <Group justify="space-between" align="center">
          <Button
            component={Link}
            href="/"
            variant="subtle"
            color="gray"
            size="sm"
            leftSection={
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
            }
          >
            Back to Home
          </Button>
          <Badge variant="outline" color="teal">
            {doc
              ? `Versi ${doc.version} · ${formatDateId(doc.publishedAt)}`
              : "Last updated: September 2026"}
          </Badge>
        </Group>

        <div>
          <Title order={1} fz={{ base: "1.8rem", sm: "2.4rem" }} fw={900} mb="xs">
            {doc?.title || "Kebijakan Privasi (Privacy Policy)"}
          </Title>
          <Text c="dimmed" size="sm">
            Privasi dan kerahasiaan data Anda adalah prioritas utama di{" "}
            <span className={classes.brandHighlight}>satulabs.id</span>. Kebijakan ini menjelaskan bagaimana kami mengumpulkan, menggunakan, dan melindungi data pribadi Anda.
          </Text>
        </div>

        <Divider />

        <Paper p="xl" withBorder radius="md" bg="var(--mantine-color-dark-8, #14171f)">
          <Stack gap="xl">
            {doc?.contentId ? (
              <div className={classes.preLineContent}>
                <Text size="sm" c="gray.3" lh={1.8}>
                  {doc.contentId}
                </Text>
              </div>
            ) : (
              <>
                <section>
                  <Title order={3} size="h4" mb="xs" c="white">
                    1. Informasi yang Kami Kumpulkan
                  </Title>
                  <Stack gap="md" mt="xs">
                    <div>
                      <Text fw={600} size="sm" c="gray.2" mb="xs">
                        1.1. Data Pengguna
                      </Text>
                      <Text size="sm" c="gray.3" lh={1.6} mb="xs">
                        Kami hanya mengumpulkan informasi yang esensial untuk memproses akun dan antrean kreasi:
                      </Text>
                      <List spacing="xs" size="sm" c="gray.3" pl="md">
                        <List.Item>Alamat email aktif untuk verifikasi OTP login</List.Item>
                        <List.Item>Nama tampilan / profil pengguna</List.Item>
                        <List.Item>Riwayat transaksi dan mutasi saldo sparks</List.Item>
                        <List.Item>Parameter prompt kreasi yang Anda kirimkan ke studio</List.Item>
                      </List>
                    </div>

                    <div>
                      <Text fw={600} size="sm" c="gray.2" mb="xs">
                        1.2. Transparansi Antrean &amp; Keamanan Sesi
                      </Text>
                      <Text size="sm" c="gray.3" lh={1.6}>
                        Data teknis sesi dan alamat IP sementara dicatat semata-mata untuk mencegah serangan brute-force, memastikan proteksi satu sesi aktif anti-bajak, dan melindungi saldo akun Anda.
                      </Text>
                    </div>
                  </Stack>
                </section>

                <section>
                  <Title order={3} size="h4" mb="xs" c="white">
                    2. Kerahasiaan Karya &amp; Retensi 14 Hari
                  </Title>
                  <Text size="sm" c="gray.3" lh={1.6}>
                    Seluruh gambar dan video yang Anda buat adalah milik Anda secara privat dan <strong>bukan konsumsi publik</strong>. Kami menyediakan retensi penyimpanan cloud selama 14 hari di Galeri pribadi Anda. Kami <strong>tidak pernah menjual data Anda</strong> atau menggunakan karya Anda sebagai data latih model AI publik tanpa persetujuan eksplisit.
                  </Text>
                </section>

                <section>
                  <Title order={3} size="h4" mb="xs" c="white">
                    3. Keamanan &amp; Perlindungan Data
                  </Title>
                  <Text size="sm" c="gray.3" lh={1.6}>
                    Seluruh transmisi data antara peramban Anda dan studio Satulabs dienkripsi dengan standar HTTPS / TLS mutakhir. Token autentikasi sesi disimpan dalam cookie aman beratribut HttpOnly dan SameSite=Lax.
                  </Text>
                </section>
              </>
            )}
          </Stack>
        </Paper>

        <Group justify="center" mt="md">
          <Button
            component={Link}
            href="/"
            variant="gradient"
            gradient={{ from: "#3b82f6", to: "#8b5cf6", deg: 135 }}
            size="md"
          >
            Saya Mengerti &amp; Kembali ke Beranda
          </Button>
        </Group>
      </Stack>
    </Container>
  );
}
