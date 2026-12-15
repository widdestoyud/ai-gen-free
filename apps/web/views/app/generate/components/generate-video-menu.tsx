"use client";

import { Button, Group, Menu, Text, UnstyledButton } from "@mantine/core";
import { AppIcon } from "@/components/app-icon";
import { useI18n } from "@/lib/i18n";
import classes from "./generate-studio.module.css";

const DURATIONS: Array<"6s" | "10s" | "15s"> = ["6s", "10s", "15s"];
const RESOLUTIONS: Array<"480p" | "720p" | "1080p"> = ["480p", "720p", "1080p"];

export function GenerateDurationMenu({
  value,
  onChange,
}: {
  value: "6s" | "10s" | "15s";
  onChange: (val: "6s" | "10s" | "15s") => void;
}) {
  const { t } = useI18n("generate");
  return (
    <Menu position="top-end" shadow="md" width={140}>
      <Menu.Target>
        <UnstyledButton className={classes.menuBtn} aria-label={t("aria.video_duration")}>
          <AppIcon name="clock" size={14} />
          <span suppressHydrationWarning>{value}</span>
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        {DURATIONS.map((dur) => (
          <Menu.Item
            key={dur}
            onClick={() => onChange(dur)}
            rightSection={dur === value ? <AppIcon name="check" size={14} /> : null}
          >
            <Text size="sm" fw={dur === value ? 600 : 400}>
              {dur}
            </Text>
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}

export function GenerateResolutionMenu({
  value,
  onChange,
}: {
  value: "480p" | "720p" | "1080p";
  onChange: (val: "480p" | "720p" | "1080p") => void;
}) {
  const { t } = useI18n("generate");
  return (
    <Menu position="top-end" shadow="md" width={140}>
      <Menu.Target>
        <UnstyledButton className={classes.menuBtn} aria-label={t("aria.video_resolution")}>
          <AppIcon name="monitor" size={14} />
          <span suppressHydrationWarning>{value}</span>
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        {RESOLUTIONS.map((res) => (
          <Menu.Item
            key={res}
            onClick={() => onChange(res)}
            rightSection={res === value ? <AppIcon name="check" size={14} /> : null}
          >
            <Text size="sm" fw={res === value ? 600 : 400}>
              {res}
            </Text>
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
