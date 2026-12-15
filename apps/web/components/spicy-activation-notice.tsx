"use client";

import { Anchor, Text } from "@mantine/core";
import { useI18n } from "@/lib/i18n";

const PROFILE_PATH = "/app/profile";

/** Pesan hasil aktivasi Spicy di studio: error, atau tanggal lahir belum diisi + tautan Profil (tab baru agar input studio tidak hilang). */
export function SpicyActivationNotice({ error, needsDob }: { error: string | null; needsDob: boolean }) {
  const { t } = useI18n("generate");
  if (needsDob) {
    return (
      <Text size="xs">
        {t("spicy_cta.dob_required")}{" "}
        <Anchor href={PROFILE_PATH} target="_blank" rel="noopener" size="xs" fw={600}>
          {t("spicy_cta.open_profile")}
        </Anchor>
      </Text>
    );
  }
  if (error) {
    return (
      <Text size="xs" c="red">
        {error}
      </Text>
    );
  }
  return null;
}
