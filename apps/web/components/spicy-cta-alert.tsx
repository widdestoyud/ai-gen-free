"use client";

import { Alert, Button, Stack, Text } from "@mantine/core";
import { SpicyActivationNotice } from "@/components/spicy-activation-notice";
import { SpicyConsentModal } from "@/components/spicy-consent-modal";
import { useSpicyActivation } from "@/hooks/use-spicy-activation";
import { useI18n } from "@/lib/i18n";

/** Info tambahan + CTA Spicy di bawah pesan W002 pada model Standar (ADR 0019). */
export function SpicyCtaAlert({ onActivated }: { onActivated: () => void }) {
  const { t } = useI18n("generate");
  const spicy = useSpicyActivation({
    source: "error_cta",
    onUpdated: (enabled) => {
      if (enabled) onActivated();
    },
  });

  async function handleClick() {
    const step = await spicy.requestActivation();
    if (step === "already_enabled") onActivated();
  }

  return (
    <>
      <Alert color="grape" variant="light" radius="md">
        <Stack gap="xs">
          <Text size="sm">{t("spicy_cta.hint")}</Text>
          <Text size="xs" c="dimmed">
            {t("spicy_cta.notice")}
          </Text>
          {!spicy.consentOpened ? <SpicyActivationNotice error={spicy.error} needsDob={spicy.needsDob} /> : null}
          <div>
            <Button size="xs" color="grape" onClick={() => void handleClick()} loading={spicy.saving}>
              {t("spicy_cta.button")}
            </Button>
          </div>
        </Stack>
      </Alert>
      <SpicyConsentModal {...spicy.consentModalProps} />
    </>
  );
}
