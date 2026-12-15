"use client";

import { Popover, Tooltip } from "@mantine/core";
import { AppIcon } from "@/components/app-icon";
import { SpicyActivationNotice } from "@/components/spicy-activation-notice";
import { SpicyConsentModal } from "@/components/spicy-consent-modal";
import { useSpicyActivation } from "@/hooks/use-spicy-activation";
import { useI18n } from "@/lib/i18n";
import classes from "./generate-studio.module.css";

type SpicyFilter = "normal" | "spicy";

const VARIANT_CLASSES = {
  dock: {
    segment: classes.pillSegment,
    btn: classes.pillBtn,
    active: classes.pillBtnActive,
    spicyActive: classes.pillBtnSpicyActive,
  },
  settings: {
    segment: classes.settingsPillRow,
    btn: classes.settingsPillBtn,
    active: classes.settingsPillBtnActive,
    spicyActive: classes.settingsPillBtnSpicyActive,
  },
} as const;

export type SpicyFilterPillProps = {
  spicyModeEnabled: boolean;
  filter: SpicyFilter;
  onChange: (filter: SpicyFilter) => void;
  /** Dipanggil setelah Spicy berhasil diaktifkan dari pill terkunci. */
  onActivated: () => void;
  variant?: keyof typeof VARIANT_CLASSES;
};

/** Pill Standar/Spicy. Saat Spicy belum aktif, tombol Spicy tampil terkunci dan memicu flow aktivasi bersama (ADR 0020). */
export function SpicyFilterPill({ spicyModeEnabled, filter, onChange, onActivated, variant = "dock" }: SpicyFilterPillProps) {
  const { t } = useI18n("generate");
  const cls = VARIANT_CLASSES[variant];
  const spicy = useSpicyActivation({
    source: "studio_pill",
    onUpdated: (enabled) => {
      if (enabled) onActivated();
    },
  });
  const locked = !spicyModeEnabled;
  const noticeOpened = locked && !spicy.consentOpened && (Boolean(spicy.error) || spicy.needsDob);
  const standardActive = locked || filter === "normal";

  async function handleSpicyClick() {
    if (!locked) {
      onChange("spicy");
      return;
    }
    const step = await spicy.requestActivation();
    if (step === "already_enabled") onActivated();
  }

  const spicyButton = (
    <button
      type="button"
      className={`${cls.btn} ${!locked && filter === "spicy" ? cls.spicyActive : ""}`}
      onClick={() => void handleSpicyClick()}
      disabled={spicy.saving}
      aria-label={locked ? t("spicy_locked_tooltip") : t("aria.filter_spicy")}
    >
      {locked ? <AppIcon name="lock" size={13} /> : null}
      <span>{t("mode_spicy")}</span>
    </button>
  );

  return (
    <>
      <div className={cls.segment}>
        <button
          type="button"
          className={`${cls.btn} ${standardActive ? cls.active : ""}`}
          onClick={() => onChange("normal")}
          aria-label={t("aria.filter_standard")}
        >
          <span>{t("mode_standard")}</span>
        </button>
        {locked ? (
          <Popover opened={noticeOpened} onChange={(opened) => !opened && spicy.clearNotice()} withArrow width={260} position="top">
            <Popover.Target>
              <span className={classes.pillTarget}>
                <Tooltip label={t("spicy_locked_tooltip")} withArrow multiline w={220} disabled={noticeOpened}>
                  {spicyButton}
                </Tooltip>
              </span>
            </Popover.Target>
            <Popover.Dropdown>
              <SpicyActivationNotice error={spicy.error} needsDob={spicy.needsDob} />
            </Popover.Dropdown>
          </Popover>
        ) : (
          spicyButton
        )}
      </div>
      <SpicyConsentModal {...spicy.consentModalProps} />
    </>
  );
}
