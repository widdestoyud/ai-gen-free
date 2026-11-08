"use client";

import { useState } from "react";
import { Container } from "@mantine/core";
import classes from "./landing.module.css";
import { useI18n } from "@/lib/i18n";
import { useShowcase, type ShowcaseFilterTag } from "@/hooks/use-showcase";
import type { PublicShowcaseItem } from "@/lib/showcase";

interface LandingModelsProps {
  onStartCreation?: () => void;
  showcase?: ReturnType<typeof useShowcase>;
}

function getAspectRatioClass(ratio: string) {
  switch (ratio) {
    case "1:1":
      return classes.ratioSquare;
    case "3:2":
      return classes.ratio3x2;
    case "2:3":
      return classes.ratio2x3;
    case "16:9":
      return classes.ratio16x9;
    case "9:16":
      return classes.ratio9x16;
    default:
      return classes.ratio3x2;
  }
}

function ShowcaseCard({
  item,
  onOpenInspector,
  t,
}: {
  item: PublicShowcaseItem;
  onOpenInspector: (item: PublicShowcaseItem) => void;
  t: (key: string) => string;
}) {
  const [hovered, setHovered] = useState(false);
  const isVideo = item.mediaType === "video" && Boolean(item.previewVideoUrl);
  const ratioClass = getAspectRatioClass(item.aspectRatio);

  return (
    <div
      className={classes.luminaFragmentCard}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Container DIV without role="button" to strictly satisfy WCAG 4.1.2 */}
      <div
        className={`${classes.luminaCardCover} ${ratioClass}`}
        onClick={() => onOpenInspector(item)}
      >
        {isVideo && hovered ? (
          <video
            src={item.previewVideoUrl || undefined}
            poster={item.thumbnailUrl}
            autoPlay
            loop
            muted
            playsInline
            preload="none"
            className={classes.luminaCardMedia}
          />
        ) : (
          <img
            src={item.thumbnailUrl}
            alt={item.title}
            loading="lazy"
            decoding="async"
            className={classes.luminaCardMedia}
          />
        )}

        {/* AI Badge at top left */}
        <span className={classes.luminaAiBadge}>AI</span>

        {/* Hover Overlay with Action Buttons */}
        <div className={classes.luminaCardHoverOverlay}>
          <div className={classes.luminaCardFooterRow}>
            <div className={classes.luminaCardUser}>
              <span className={classes.luminaCardUsername}>
                {item.author}
              </span>
            </div>

            <div className={classes.luminaCardActions}>
              {/* Detail / Inspector Button */}
              <button
                className={classes.luminaPromptActionBtn}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenInspector(item);
                }}
                title={t("models.view_details")}
                aria-label={t("models.view_details")}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  <line x1="11" y1="8" x2="11" y2="14" />
                  <line x1="8" y1="11" x2="14" y2="11" />
                </svg>
              </button>

              {/* Prompt Action Button */}
              <button
                className={classes.luminaPromptActionBtn}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenInspector(item);
                }}
                title={t("models.use_prompt")}
                aria-label={t("models.use_prompt")}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 18 18"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M6.20068 16.0691C7.41687 15.8114 8.9888 15.4783 10.2143 15.2187C11.2948 14.9897 11.9845 13.9287 11.7556 12.8481C11.5857 12.0463 11.3929 11.1362 11.2373 10.402M6.20068 16.0691C5.93304 16.1258 5.62912 16.1902 5.32211 16.2552C4.24153 16.4842 3.1799 15.7938 2.95095 14.7132L1.91456 9.8218C1.6856 8.74122 2.37598 7.67963 3.45656 7.45068L8.34798 6.41428C9.42856 6.18533 10.4901 6.87533 10.719 7.95591C10.8889 8.75769 11.0817 9.66775 11.2373 10.402M6.20068 16.0691C6 12.3748 7.875 10.8748 11.2373 10.402"
                    stroke="white"
                    strokeOpacity="0.85"
                    strokeWidth="1.5"
                  />
                  <circle cx="4.5" cy="10" r="0.75" fill="white" fillOpacity="0.85" />
                  <path
                    d="M15.5263 0.973775C15.6485 0.799516 15.9215 0.871217 15.9422 1.08299L16.0793 2.48415C16.1011 2.70609 16.2187 2.90746 16.4013 3.03544L17.5542 3.84339C17.7285 3.96551 17.6568 4.23851 17.445 4.25924L16.0438 4.39638C15.8219 4.4181 15.6205 4.5357 15.4925 4.71832L14.6846 5.87125C14.5625 6.04551 14.2895 5.97381 14.2687 5.76203L14.1316 4.36088C14.1099 4.13894 13.9923 3.93757 13.8097 3.80959L12.6567 3.00163C12.4825 2.87951 12.5542 2.60651 12.7659 2.58579L14.1671 2.44864C14.389 2.42692 14.5904 2.30932 14.7184 2.1267L15.5263 0.973775Z"
                    fill="white"
                    fillOpacity="0.85"
                  />
                </svg>
              </button>

              {/* More (Dots) Button */}
              <button
                className={classes.luminaIconBtn}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenInspector(item);
                }}
                title={t("models.more_options")}
                aria-label={t("models.more_options")}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M3 12C3 10.8954 3.89543 10 5 10C6.10457 10 7 10.8954 7 12C7 13.1046 6.10457 14 5 14C3.89543 14 3 13.1046 3 12ZM10 12C10 10.8954 10.8954 10 12 10C13.1046 10 14 10.8954 14 12C14 13.1046 13.1046 14 12 14C10.8954 14 10 13.1046 10 12ZM17 12C17 10.8954 17.8954 10 19 10C20.1046 10 21 10.8954 21 12C21 13.1046 20.1046 14 19 14C17.8954 14 17 13.1046 17 12Z"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingModels({ showcase: externalShowcase }: LandingModelsProps) {
  const t = useI18n("landing");
  const internalShowcase = useShowcase();
  const showcase = externalShowcase || internalShowcase;

  return (
    <section className={classes.inspirationSection} id="video-ai">
      <Container size="xl">
        <div className="relative z-10">
          <div className="mb-[20px]">
            {/* Header: Inspiration Title */}
            <div className="mb-[16px] flex justify-between items-start md:items-center">
              <div>
                <h2
                  id="lumina-inspiration-heading"
                  className={classes.inspirationTitle}
                >
                  {t("models.title")}
                </h2>
                <div className={classes.inspirationSubtitle}>
                  {t("models.subtitle")}
                </div>
              </div>
            </div>

            {/* Tags: All / Image / Video */}
            <div className={classes.luminaTagsList} role="tablist" aria-label={t("models.title")}>
              <button
                type="button"
                role="tab"
                aria-selected={showcase.activeFilter === "all"}
                className={`${classes.luminaTag} ${
                  showcase.activeFilter === "all" ? classes.luminaTagSelected : ""
                }`}
                onClick={() => showcase.setActiveFilter("all")}
              >
                {t("models.tag_all")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={showcase.activeFilter === "image"}
                className={`${classes.luminaTag} ${
                  showcase.activeFilter === "image" ? classes.luminaTagSelected : ""
                }`}
                onClick={() => showcase.setActiveFilter("image")}
                id="image-ai"
              >
                {t("models.tag_image")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={showcase.activeFilter === "video"}
                className={`${classes.luminaTag} ${
                  showcase.activeFilter === "video" ? classes.luminaTagSelected : ""
                }`}
                onClick={() => showcase.setActiveFilter("video")}
              >
                {t("models.tag_video")}
              </button>
            </div>
          </div>

          {/* Masonry / Waterfall Gallery Grid */}
          <div className={classes.luminaMasonryGrid}>
            {showcase.items.map((item) => (
              <ShowcaseCard
                key={item.id}
                item={item}
                onOpenInspector={showcase.openInspector}
                t={t}
              />
            ))}
          </div>

          {/* Load More Button */}
          {showcase.hasMore && (
            <div className={classes.loadMoreContainer}>
              <button
                type="button"
                className={classes.loadMoreBtn}
                onClick={showcase.loadMore}
                disabled={showcase.loadingMore}
              >
                {showcase.loadingMore ? "..." : t("models.load_more")}
              </button>
            </div>
          )}
        </div>
      </Container>
    </section>
  );
}
