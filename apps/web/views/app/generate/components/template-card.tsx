"use client";

import { useEffect, useRef, useState } from "react";
import { getTemplateAspectRatio, type CustomerTemplate } from "@/lib/template-apply";
import classes from "./template-card.module.css";

export interface TemplateCardProps {
  template: CustomerTemplate;
  revealed: boolean;
  onReveal: (id: string) => void;
  onTry: (template: CustomerTemplate) => void;
  tryLabel: string;
}

const MAX_VISIBLE_REFS = 3;

export function TemplateCard({
  template,
  revealed,
  onReveal,
  onTry,
  tryLabel,
}: TemplateCardProps) {
  const visibleRefs = template.images.slice(0, MAX_VISIBLE_REFS);
  const extraCount = Math.max(0, template.images.length - MAX_VISIBLE_REFS);

  const isVideo = template.mediaType === "video" && Boolean(template.videoUrl);
  const [isHovering, setIsHovering] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!isVideo || !videoRef.current) return;
    if (isHovering || revealed) {
      videoRef.current.play().catch(() => {});
    } else {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
  }, [isVideo, isHovering, revealed]);

  const handleCardClick = () => {
    const isTouchOnly =
      typeof window !== "undefined" &&
      window.matchMedia("(hover: none)").matches;

    if (isTouchOnly) {
      if (!revealed) {
        onReveal(template.id);
      } else {
        onReveal("");
      }
      return;
    }

    onTry(template);
  };

  const aspectValue = getTemplateAspectRatio(template);
  const coverSrc = template.coverUrl.includes("?")
    ? `${template.coverUrl}&thumb=1`
    : `${template.coverUrl}?thumb=1`;

  return (
    <article
      className={`${classes.card} ${revealed ? classes.cardRevealed : ""}`}
      style={{ aspectRatio: aspectValue }}
      onClick={handleCardClick}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      <img
        src={coverSrc}
        alt={template.title}
        loading="lazy"
        decoding="async"
        className={`${classes.coverImage} ${isVideo && (isHovering || revealed) ? classes.coverImageHidden : ""}`}
      />

      {isVideo && template.videoUrl ? (
        <video
          ref={videoRef}
          src={template.videoUrl}
          poster={coverSrc}
          muted
          loop
          playsInline
          preload="metadata"
          className={`${classes.videoPlayer} ${isHovering || revealed ? classes.videoPlayerActive : ""}`}
        />
      ) : null}

      {isVideo ? (
        <div className={classes.videoBadge} aria-label="Video">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5 3 19 12 5 21 5 3" />
          </svg>
        </div>
      ) : null}

      {visibleRefs.length > 0 ? (
        <div className={classes.refCluster} aria-hidden="true">
          {visibleRefs.map((img, idx) => (
            <div key={img.id} className={classes.refThumbItem}>
              <img
                src={img.url}
                alt={img.alias ?? `Referensi ${idx + 1}`}
                loading="lazy"
                decoding="async"
                className={classes.refThumbImg}
              />
            </div>
          ))}
          {extraCount > 0 ? (
            <span className={classes.refExtraChip}>+{extraCount}</span>
          ) : null}
        </div>
      ) : null}

      <div className={classes.overlay}>
        <button
          type="button"
          className={classes.tryButton}
          aria-label={`${tryLabel}: ${template.title}`}
          onClick={(e) => {
            e.stopPropagation();
            onTry(template);
          }}
        >
          {tryLabel}
        </button>

        <p className={classes.titleCaption}>{template.title}</p>
      </div>
    </article>
  );
}
