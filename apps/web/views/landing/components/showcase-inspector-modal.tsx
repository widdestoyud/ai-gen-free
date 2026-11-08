"use client";

import { useState } from "react";
import {
  Modal,
  Stack,
  Group,
  Badge,
  Title,
  Text,
  Button,
} from "@mantine/core";
import { useI18n } from "@/lib/i18n";
import { type PublicShowcaseItem, formatCanonicalModelLabel } from "@/lib/showcase";
import classes from "./landing.module.css";

export interface ShowcaseInspectorModalProps {
  opened: boolean;
  item: PublicShowcaseItem | null;
  onClose: () => void;
  onTryInStudio: (item: PublicShowcaseItem) => void;
}

export function ShowcaseInspectorModal({
  opened,
  item,
  onClose,
  onTryInStudio,
}: ShowcaseInspectorModalProps) {
  const t = useI18n("landing");
  const [copied, setCopied] = useState(false);

  if (!item) return null;

  const handleCopyPrompt = async () => {
    if (!item.prompt) return;
    try {
      await navigator.clipboard.writeText(item.prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const isVideo = item.mediaType === "video" && Boolean(item.previewVideoUrl);

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size="lg"
      centered
      withCloseButton
      title={item.title}
      classNames={{
        content: classes.inspectorModalContent,
      }}
    >
      <Stack gap="md">
        {/* Media Preview Box */}
        <div className={classes.inspectorMediaContainer}>
          {isVideo ? (
            <video
              src={item.previewVideoUrl || undefined}
              poster={item.thumbnailUrl}
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              className={classes.inspectorMediaVideo}
            />
          ) : (
            <img
              src={item.thumbnailUrl}
              alt={item.title}
              className={classes.inspectorMediaImg}
              loading="lazy"
            />
          )}
        </div>

        {/* Title, Author & Metadata Badges */}
        <div>
          <Title order={3} c="white" fw={700} fz="1.25rem" mb={4}>
            {item.title}
          </Title>
          <Text size="xs" c="dimmed">
            Oleh: {item.author || "Satulabs Studio"}
          </Text>
        </div>

        <Group gap="xs" wrap="wrap">
          <Badge
            variant="light"
            color={item.mediaType === "video" ? "cyan" : "teal"}
            size="sm"
            radius="sm"
          >
            {item.mediaType === "video"
              ? t("models.inspector.badge_video")
              : t("models.inspector.badge_image")}
          </Badge>
          <Badge variant="outline" color="blue" size="sm" radius="sm">
            {formatCanonicalModelLabel(item.modelId)}
          </Badge>
          <Badge variant="outline" color="gray" size="sm" radius="sm">
            {t("models.inspector.meta_ratio")}: {item.aspectRatio}
          </Badge>
          <Badge variant="filled" color="yellow.8" size="sm" radius="sm">
            {t("models.inspector.sparks_value", { cost: String(item.estimatedSparks || 10) })}
          </Badge>
        </Group>

        {/* Prompt Section */}
        <Stack gap={6}>
          <Group justify="space-between" align="center">
            <Text size="xs" fw={600} c="dimmed">
              {t("models.inspector.prompt_label")}
            </Text>
            <Button
              variant="subtle"
              color={copied ? "teal" : "blue"}
              size="compact-xs"
              onClick={handleCopyPrompt}
              leftSection={
                copied ? (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                )
              }
            >
              {copied
                ? t("models.inspector.btn_copied")
                : t("models.inspector.btn_copy_prompt")}
            </Button>
          </Group>

          <div className={classes.inspectorPromptBox}>
            {item.prompt}
          </div>
        </Stack>

        {/* Primary Action Button */}
        <Button
          variant="gradient"
          gradient={{ from: "#3b82f6", to: "#8b5cf6", deg: 135 }}
          size="md"
          radius="md"
          fullWidth
          onClick={() => onTryInStudio(item)}
          rightSection={
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          }
        >
          {t("models.inspector.btn_try_studio")}
        </Button>
      </Stack>
    </Modal>
  );
}
