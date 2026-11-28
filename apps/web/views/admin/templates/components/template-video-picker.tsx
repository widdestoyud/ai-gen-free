"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Badge, Button, Group, Loader, Text } from "@mantine/core";
import { ErrorAlert } from "@/components/error-alert";
import { requestJson } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import {
  MAX_TEMPLATE_VIDEO_BYTES,
  MAX_TEMPLATE_VIDEO_MB,
  type TemplateAssetValue,
  type TemplateVideoSelection,
} from "../types";
import classes from "./template-image-picker.module.css";

const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm", "image/gif"]);
const ALLOWED_VIDEO_EXT_RE = /\.(mp4|webm|gif)$/i;

function VideoIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="4" width="14" height="16" rx="2" />
      <polygon points="16 10 22 6 22 18 16 14" />
    </svg>
  );
}

function extractPosterFromVideoFile(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("Document is undefined"));
      return;
    }
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.remove();
    };

    video.onloadeddata = () => {
      video.currentTime = Math.min(0.1, video.duration > 0 ? video.duration / 2 : 0.1);
    };

    video.onseeked = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 360;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          cleanup();
          reject(new Error("Canvas context unavailable"));
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            cleanup();
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error("Canvas export to webp returned null"));
            }
          },
          "image/webp",
          0.88,
        );
      } catch (err) {
        cleanup();
        reject(err);
      }
    };

    video.onerror = () => {
      cleanup();
      reject(new Error("Failed to load video file"));
    };
  });
}

export type TemplateVideoPickerProps = {
  videoKey: string | null;
  videoUrl: string | null;
  cover: TemplateAssetValue | null;
  onChange: (selection: TemplateVideoSelection | null) => void;
  label: string;
  required?: boolean;
  disabled?: boolean;
  error?: string | null;
};

export function TemplateVideoPicker({
  videoKey,
  videoUrl,
  cover,
  onChange,
  label,
  required = false,
  disabled = false,
  error,
}: TemplateVideoPickerProps) {
  const t = useI18n("admin");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState("");
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);
  const [errorTxId, setErrorTxId] = useState<string | undefined>(undefined);

  const isLocked = disabled || uploading;

  const clearError = () => {
    setLocalError("");
    setErrorCode(undefined);
    setErrorTxId(undefined);
  };

  const uploadFile = async (file: File) => {
    const cleanType = file.type.toLowerCase();
    const validType =
      ALLOWED_VIDEO_TYPES.has(cleanType) || (!file.type && ALLOWED_VIDEO_EXT_RE.test(file.name));

    if (!validType) {
      setLocalError(t("templates.error_video_type"));
      setErrorCode(undefined);
      setErrorTxId(undefined);
      return;
    }

    if (file.size <= 0 || file.size > MAX_TEMPLATE_VIDEO_BYTES) {
      setLocalError(t("templates.error_video_size", { maxMb: MAX_TEMPLATE_VIDEO_MB }));
      setErrorCode(undefined);
      setErrorTxId(undefined);
      return;
    }

    clearError();
    setUploading(true);

    try {
      // 1. Dapatkan poster blob
      let posterBlob: Blob;
      if (cleanType === "image/gif" || file.name.toLowerCase().endsWith(".gif")) {
        posterBlob = file;
      } else {
        try {
          posterBlob = await extractPosterFromVideoFile(file);
        } catch {
          setLocalError(t("templates.error_video_extract"));
          setUploading(false);
          return;
        }
      }

      // 2. Unggah poster ke /api/admin/templates/assets dan video ke /api/admin/templates/video-assets secara paralel
      const posterFormData = new FormData();
      posterFormData.append("file", posterBlob, "poster.webp");

      const videoFormData = new FormData();
      videoFormData.append("file", file);

      const [posterRes, videoRes] = await Promise.all([
        requestJson<TemplateAssetValue>("/api/admin/templates/assets", {
          method: "POST",
          body: posterFormData,
        }),
        requestJson<{ key: string; url: string }>("/api/admin/templates/video-assets", {
          method: "POST",
          body: videoFormData,
        }),
      ]);

      setUploading(false);

      if (!posterRes.ok) {
        setLocalError(posterRes.message || t("templates.error_asset_upload"));
        setErrorCode(posterRes.code);
        setErrorTxId(posterRes.transaction_id);
        return;
      }

      if (!videoRes.ok) {
        setLocalError(videoRes.message || t("templates.error_asset_upload"));
        setErrorCode(videoRes.code);
        setErrorTxId(videoRes.transaction_id);
        return;
      }

      onChange({
        videoKey: videoRes.data.key,
        videoUrl: videoRes.data.url,
        cover: posterRes.data,
      });
    } catch (err) {
      setUploading(false);
      setLocalError(err instanceof Error ? err.message : t("templates.error_asset_upload"));
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file || isLocked) return;
    void uploadFile(file);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isLocked) {
      setDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (isLocked) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void uploadFile(file);
    }
  };

  const handleDropzoneClick = () => {
    if (isLocked) return;
    fileInputRef.current?.click();
  };

  const handleRemove = () => {
    if (isLocked) return;
    clearError();
    onChange(null);
  };

  const hasValue = Boolean(videoKey && cover);

  return (
    <div className={classes.wrapper}>
      <div className={classes.labelRow}>
        <Text component="label" className={classes.label}>
          {label}
          {required ? <span className={classes.requiredMark}>*</span> : null}
        </Text>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,image/gif,.mp4,.webm,.gif"
        className={classes.hiddenInput}
        onChange={handleFileChange}
        disabled={isLocked}
        aria-hidden="true"
        tabIndex={-1}
      />

      <ErrorAlert
        message={localError || error || ""}
        code={errorCode}
        transactionId={errorTxId}
      />

      {hasValue && cover ? (
        <div className={classes.previewCard}>
          <div className={classes.previewInfo}>
            <div
              className={classes.previewThumbWrap}
              onMouseEnter={() => previewVideoRef.current?.play().catch(() => {})}
              onMouseLeave={() => {
                if (previewVideoRef.current) {
                  previewVideoRef.current.pause();
                  previewVideoRef.current.currentTime = 0;
                }
              }}
            >
              <img
                src={cover.url}
                alt={label}
                className={classes.previewThumb}
              />
              {videoUrl ? (
                <video
                  ref={previewVideoRef}
                  src={videoUrl}
                  poster={cover.url}
                  muted
                  loop
                  playsInline
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    opacity: 0,
                    transition: "opacity 200ms ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.opacity = "1";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.opacity = "0";
                  }}
                />
              ) : null}
            </div>
            <div className={classes.previewMeta}>
              <Group gap={6} wrap="wrap">
                <Badge size="xs" variant="light" color="blue">
                  {cover.width} × {cover.height} px
                </Badge>
                <Badge size="xs" variant="light" color="teal">
                  Video
                </Badge>
              </Group>
              <Text size="xs" c="dimmed" lineClamp={1}>
                {videoKey}
              </Text>
            </div>
          </div>
          <Group gap="xs">
            <Button
              size="xs"
              variant="default"
              onClick={handleDropzoneClick}
              disabled={isLocked}
            >
              {t("templates.btn_replace_video")}
            </Button>
            <Button
              size="xs"
              variant="subtle"
              color="red"
              onClick={handleRemove}
              disabled={isLocked}
            >
              {t("templates.btn_remove_video")}
            </Button>
          </Group>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={isLocked ? -1 : 0}
          className={`${classes.dropzone} ${dragging ? classes.dropzoneDragging : ""} ${
            isLocked ? classes.dropzoneDisabled : ""
          }`}
          onClick={handleDropzoneClick}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleDropzoneClick();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          aria-label={label}
        >
          {uploading ? (
            <Group gap="xs">
              <Loader size="sm" color="blue" />
              <Text size="xs" c="dimmed">
                {t("templates.extracting_poster")}
              </Text>
            </Group>
          ) : (
            <>
              <div className={classes.dropzoneIcon}>
                <VideoIcon />
              </div>
              <Text size="sm" fw={500}>
                {t("templates.dropzone_video_hint")}
              </Text>
              <Text size="xs" c="dimmed">
                {t("templates.dropzone_video_formats", { maxMb: MAX_TEMPLATE_VIDEO_MB })}
              </Text>
            </>
          )}
        </div>
      )}
    </div>
  );
}
