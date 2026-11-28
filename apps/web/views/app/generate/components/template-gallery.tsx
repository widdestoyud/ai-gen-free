"use client";

import { useState } from "react";
import { ActionIcon, Alert, Button, Group, Skeleton, Switch, Text, TextInput } from "@mantine/core";
import { AppLink } from "@/components/app-link";
import { EmptyState } from "@/components/empty-state";
import { ErrorAlert } from "@/components/error-alert";
import type { TemplateSort } from "@/hooks/use-template-gallery";
import { useI18n } from "@/lib/i18n";
import type { CustomerTemplate } from "@/lib/template-apply";
import { CloseIcon, SearchIcon } from "./generate-icons";
import { TemplateCard } from "./template-card";
import classes from "./template-gallery.module.css";

export interface TemplateGalleryProps {
  items: CustomerTemplate[];
  query: string;
  onQueryChange: (q: string) => void;
  adultOn: boolean;
  onAdultToggle: (next: boolean) => void;
  adultDisabled?: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string | null;
  onRetry: () => void;
  onTryTemplate: (template: CustomerTemplate) => void;
  sentinelRef: (node: HTMLDivElement | null) => void;
  scrollRootRef?: (node: HTMLDivElement | null) => void;
  spicyHint?: string | null;
  onDismissSpicyHint?: () => void;
}

const INITIAL_SKELETON_COUNT = 12;
const NEXT_PAGE_SKELETON_COUNT = 4;
const STAGGERED_SKELETON_ASPECTS = ["3 / 4", "9 / 16", "1 / 1", "4 / 5", "16 / 9", "2 / 3"];

export function TemplateGallery({
  items,
  query,
  onQueryChange,
  adultOn,
  onAdultToggle,
  adultDisabled = false,
  hasNextPage,
  isFetchingNextPage,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  onTryTemplate,
  sentinelRef,
  scrollRootRef,
  spicyHint,
  onDismissSpicyHint,
}: TemplateGalleryProps) {
  const { t } = useI18n("generate");
  const { t: tCommon } = useI18n("common");
  const [revealedId, setRevealedId] = useState<string>("");

  return (
    <div
      ref={scrollRootRef}
      id="studio-panel-templates"
      role="tabpanel"
      aria-labelledby="studio-tab-templates"
      className={classes.scrollContainer}
    >
      <div className={classes.stickyHeader}>
        <div className={classes.controlsRow}>
          <div
            className={`${classes.adultSwitchPill} ${adultOn ? classes.adultSwitchPillActive : ""}`}
          >
            <Switch
              checked={adultOn}
              onChange={(e) => onAdultToggle(e.currentTarget.checked)}
              disabled={adultDisabled}
              label={t("templates.adult_toggle")}
              size="sm"
              color="red"
              classNames={{ label: classes.adultSwitchLabel }}
              aria-label={t("templates.adult_toggle")}
            />
          </div>

          <TextInput
            value={query}
            onChange={(e) => onQueryChange(e.currentTarget.value)}
            placeholder={t("templates.search_placeholder")}
            aria-label={t("templates.search_placeholder")}
            size="sm"
            radius="xl"
            leftSection={<SearchIcon size={15} />}
            rightSection={
              query.length > 0 ? (
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size="sm"
                  radius="xl"
                  onClick={() => onQueryChange("")}
                  aria-label={tCommon("close")}
                >
                  <CloseIcon size={12} />
                </ActionIcon>
              ) : null
            }
            className={classes.searchInput}
            classNames={{ input: classes.searchField }}
          />
        </div>

        {spicyHint ? (
          <Alert
            color="red"
            variant="light"
            radius="md"
            withCloseButton
            onClose={onDismissSpicyHint}
            className={classes.spicyHintAlert}
          >
            <Group gap="xs" align="center" wrap="wrap">
              <Text size="xs">{spicyHint}</Text>
              <AppLink href="/app/profile">{t("templates.spicy_profile_link")}</AppLink>
            </Group>
          </Alert>
        ) : null}
      </div>

      <div className={classes.gridSection}>
        {isLoading ? (
          <div className={classes.masonry} aria-busy="true" aria-label={tCommon("loading")}>
            {Array.from({ length: INITIAL_SKELETON_COUNT }).map((_, idx) => (
              <div key={idx} className={classes.masonryItem}>
                <Skeleton
                  radius={12}
                  className={classes.skeletonCard}
                  style={{
                    aspectRatio: STAGGERED_SKELETON_ASPECTS[idx % STAGGERED_SKELETON_ASPECTS.length],
                  }}
                />
              </div>
            ))}
          </div>
        ) : isError && items.length === 0 ? (
          <div className={classes.statusArea}>
            <ErrorAlert message={errorMessage || t("templates.load_error")} />
            <Button variant="default" size="sm" radius="xl" onClick={onRetry}>
              {t("templates.retry")}
            </Button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState>{t("templates.empty")}</EmptyState>
        ) : (
          <>
            <div className={classes.masonry}>
              {items.map((tpl) => (
                <div key={tpl.id} className={classes.masonryItem}>
                  <TemplateCard
                    template={tpl}
                    revealed={revealedId === tpl.id}
                    onReveal={setRevealedId}
                    onTry={(selected) => {
                      setRevealedId("");
                      onTryTemplate(selected);
                    }}
                    tryLabel={t("templates.try")}
                  />
                </div>
              ))}

              {isFetchingNextPage
                ? Array.from({ length: NEXT_PAGE_SKELETON_COUNT }).map((_, idx) => (
                    <div key={`next-skeleton-${idx}`} className={classes.masonryItem}>
                      <Skeleton
                        radius={12}
                        className={classes.skeletonCard}
                        style={{
                          aspectRatio: STAGGERED_SKELETON_ASPECTS[(items.length + idx) % STAGGERED_SKELETON_ASPECTS.length],
                        }}
                      />
                    </div>
                  ))
                : null}
            </div>

            {isError ? (
              <div className={classes.statusArea}>
                <ErrorAlert message={errorMessage || t("templates.load_error")} />
                <Button variant="default" size="sm" radius="xl" onClick={onRetry}>
                  {t("templates.retry")}
                </Button>
              </div>
            ) : null}

            {!hasNextPage && !isFetchingNextPage ? (
              <p className={classes.endText}>{t("templates.end")}</p>
            ) : null}

            <div ref={sentinelRef} className={classes.sentinel} aria-hidden="true" />
          </>
        )}
      </div>
    </div>
  );
}
