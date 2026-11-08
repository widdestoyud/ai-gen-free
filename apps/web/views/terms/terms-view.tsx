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
  Anchor,
} from "@mantine/core";
import Link from "next/link";
import { requestJson } from "@/lib/api";
import type { LegalDocumentDto } from "@/lib/legal";
import { formatDateId } from "@/lib/format";
import classes from "./terms.module.css";

export function TermsPageView() {
  const [doc, setDoc] = useState<LegalDocumentDto | null>(null);

  useEffect(() => {
    let active = true;
    requestJson<LegalDocumentDto>("/api/catalog/legal/terms").then((res) => {
      if (active && res.ok && res.data) {
        setDoc(res.data);
      }
    }).catch(() => {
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
          <Badge variant="outline" color="blue">
            {doc
              ? `Versi ${doc.version} · ${formatDateId(doc.publishedAt)}`
              : "Last updated: September 2026"}
          </Badge>
        </Group>

        <div>
          <Title order={1} fz={{ base: "1.8rem", sm: "2.4rem" }} fw={900} mb="xs">
            {doc?.title || "Ketentuan Layanan (Terms of Service)"}
          </Title>
          <Text c="dimmed" size="sm">
            Ketentuan ini merupakan kesepakatan antara Anda dan satulabs.id (&quot;kami&quot;) terkait penggunaan studio satulabs.id di{" "}
            <Anchor component={Link} href="/" c="blue.4">
              https://satulabs.id
            </Anchor>{" "}
            (&quot;Layanan&quot;). Dengan membuat akun atau menggunakan Layanan, Anda menyetujui seluruh klausul ini.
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
                    1. Cakupan Layanan
                  </Title>
                  <Text size="sm" c="gray.3" lh={1.6}>
                    satulabs.id adalah studio kreasi AI terpadu dengan satu akun dan saldo Sparks untuk seluruh model kreasi visual, foto komersial, dan video sinematik. Layanan memproses instruksi kreatif Anda dan menyajikan output komputasi beresolusi tinggi.
                  </Text>
                </section>

                <section>
                  <Title order={3} size="h4" mb="xs" c="white">
                    2. Sifat Output AI
                  </Title>
                  <Text size="sm" c="gray.3" lh={1.6}>
                    Seluruh output yang dihasilkan oleh Layanan diproses secara otomatis oleh model visual AI. Hasil kreasi adalah representasi estetika digital dan tidak dimaksudkan sebagai nasihat profesional.
                  </Text>
                </section>

                <section>
                  <Title order={3} size="h4" mb="xs" c="white">
                    3. Kelayakan Pengguna
                  </Title>
                  <Text size="sm" c="gray.3" lh={1.6}>
                    Layanan ini ditujukan untuk pengguna dewasa yang telah berusia sekurang-kurangnya 18 tahun atau telah cakap menurut hukum yang berlaku di wilayah yurisdiksi Republik Indonesia.
                  </Text>
                </section>

                <section>
                  <Title order={3} size="h4" mb="xs" c="white">
                    4. Akun &amp; Keamanan Sesi
                  </Title>
                  <Text size="sm" c="gray.3" lh={1.6}>
                    Jaga kerahasiaan kredensial dan email akun Anda. Setiap aktivitas yang dilakukan melalui akun Anda dianggap sebagai tindakan sah oleh Anda. Sistem menerapkan proteksi satu sesi aktif untuk menjaga keamanan data karya.
                  </Text>
                </section>

                <section>
                  <Title order={3} size="h4" mb="xs" c="white">
                    5. Saldo Sparks &amp; Pembayaran
                  </Title>
                  <Stack gap="xs">
                    <Text size="sm" c="gray.3" lh={1.6}>
                      <strong>Sistem Sparks:</strong> Sparks adalah satuan biaya digital platform. Biaya sparks ditampilkan secara transparan sebelum Anda memulai proses pembuatan media dan hanya dipotong apabila proses berhasil selesai dengan sukses.
                    </Text>
                    <Text size="sm" c="gray.3" lh={1.6}>
                      <strong>Garansi Proteksi:</strong> Apabila terjadi kegagalan sistem atau kendala antrean teknis, saldo sparks yang ditahan akan dikembalikan secara otomatis seutuhnya ke saldo akun Anda.
                    </Text>
                  </Stack>
                </section>

                <section>
                  <Title order={3} size="h4" mb="xs" c="white">
                    6. Privasi &amp; Retensi Media 14 Hari
                  </Title>
                  <Text size="sm" c="gray.3" lh={1.6}>
                    Seluruh karya yang Anda buat tersimpan secara privat di Galeri akun Anda selama masa retensi 14 hari. Anda bertanggung jawab untuk mengunduh karya ke penyimpanan pribadi Anda sebelum masa retensi berakhir.
                  </Text>
                </section>

                <section>
                  <Title order={3} size="h4" mb="xs" c="white">
                    7. Kontak &amp; Pusat Bantuan
                  </Title>
                  <Text size="sm" c="gray.3" lh={1.6}>
                    Untuk pertanyaan mengenai Ketentuan Layanan ini atau kendala akun, silakan hubungi tim kami atau kelola paket Anda di{" "}
                    <Anchor component={Link} href="/app" c="blue.4">
                      /app
                    </Anchor>.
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
