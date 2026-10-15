"use client";

import {
  ActionIcon,
  Badge,
  Button,
  CopyButton,
  Group,
  Modal,
  Paper,
  ScrollArea,
  Stack,
  Text,
  Tooltip,
} from "@mantine/core";
import { useEffect, useState } from "react";
import { extractReferenceImages, type JobView, type ReferenceImageItem } from "@/lib/job-status";
import { resolveUploadUrl } from "@/lib/format";
import { downloadMediaFile } from "@/lib/download-media";
import { useImageViewer } from "@/hooks/use-image-viewer";
import { useI18n } from "@/lib/i18n";
import { AppIcon } from "@/components/app-icon";
import classes from "./generate-result-modal.module.css";

function formatModalDate(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  const day = d.getDate();
  const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const month = months[d.getMonth()] || "";
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, "0");
  const mins = String(d.getMinutes()).padStart(2, "0");
  return `${day} ${month} ${year}, ${hours}.${mins}`;
}

function formatModalDateShort(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  const day = d.getDate();
  const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const month = months[d.getMonth()] || "";
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

export function GenerateResultModal({
  opened,
  onClose,
  job,
}: {
  opened: boolean;
  onClose: () => void;
  job: JobView | null;
}) {
  const { t } = useI18n("generate");
  const [previewRef, setPreviewRef] = useState<ReferenceImageItem | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const viewer = useImageViewer({ resetKey: `${job?.id}-${opened}` });

  if (!job) return null;

  const isVideo =
    job.mode?.includes("video") || job.output?.contentType.startsWith("video/");

  const handleModalClose = () => {
    setPreviewRef(null);
    viewer.resetZoom();
    onClose();
  };

  const handleDownload = async () => {
    if (!job.output?.url) return;
    setIsDownloading(true);
    try {
      await downloadMediaFile({
        url: job.output.url,
        filename: `satulabs-${job.id}`,
        isVideo,
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const modeLabel = isVideo ? t("result_modal.mode_video") : t("result_modal.mode_image");

  return (
    <>
      <Modal
        opened={opened}
        onClose={handleModalClose}
        title={t("result_modal.title")}
        size="1040px"
        centered
        padding={0}
        classNames={{
          root: classes.modalRoot,
          inner: classes.modalInner,
          content: classes.modalContentFull,
          body: classes.modalBodyNoPadding,
          header: classes.modalHeaderClean,
        }}
      >
        <div className={classes.detailModalLayout}>
          {/* Kolom Kiri: Media Showcase */}
          <div className={classes.mediaShowcaseSection}>
            <div
              ref={viewer.containerRef}
              className={classes.mediaViewerWrapper}
              data-zoomed={viewer.isZoomed ? "true" : undefined}
              data-dragging={viewer.isDragging ? "true" : undefined}
              {...(!isVideo ? viewer.viewerProps : {})}
            >
              {isVideo ? (
                <video
                  src={job.output?.url ?? ""}
                  controls
                  autoPlay
                  loop
                  className={classes.detailMedia}
                />
              ) : (
                <img
                  ref={viewer.imageRef}
                  src={job.output?.url ?? ""}
                  alt={job.prompt}
                  className={classes.detailMedia}
                />
              )}
            </div>

            {/* Kontrol Zoom (Hanya untuk Gambar) */}
            {!isVideo && job.output?.url ? (
              <div className={classes.zoomControlsBar}>
                <Tooltip label={t("result_modal.zoom_out")} withArrow position="top">
                  <button
                    type="button"
                    onClick={viewer.zoomOut}
                    disabled={!viewer.canZoomOut}
                    className={classes.zoomBtn}
                    aria-label={t("result_modal.zoom_out")}
                  >
                    <AppIcon name="zoom-out" size={15} />
                  </button>
                </Tooltip>
                <span className={classes.zoomPercent}>{viewer.zoomLevel}%</span>
                <Tooltip label={t("result_modal.zoom_in")} withArrow position="top">
                  <button
                    type="button"
                    onClick={viewer.zoomIn}
                    disabled={!viewer.canZoomIn}
                    className={classes.zoomBtn}
                    aria-label={t("result_modal.zoom_in")}
                  >
                    <AppIcon name="zoom-in" size={15} />
                  </button>
                </Tooltip>
                {viewer.isZoomed ? (
                  <Tooltip label={t("result_modal.zoom_reset")} withArrow position="top">
                    <button
                      type="button"
                      onClick={viewer.resetZoom}
                      className={classes.zoomBtn}
                      aria-label={t("result_modal.zoom_reset")}
                    >
                      <AppIcon name="zoom-reset" size={13} />
                    </button>
                  </Tooltip>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Kolom Kanan: Detail & Aksi Media */}
          <div className={classes.detailInfoSidebar}>
            <ScrollArea type="hover" className={classes.sidebarScroll}>
              <Stack gap="md" p="md">
                {/* Status & Mode Badges */}
                <Group justify="space-between" align="center">
                  <Badge variant="light" color="blue" size="md" radius="sm">
                    {modeLabel}
                  </Badge>
                  <Badge variant="light" color="green" size="md" radius="sm">
                    {t("result_modal.status_completed")}
                  </Badge>
                </Group>

                {/* Tombol Aksi Utama (Download) */}
                {job.output?.url ? (
                  <Button
                    onClick={() => void handleDownload()}
                    loading={isDownloading}
                    variant="filled"
                    color="dark.4"
                    size="md"
                    radius="md"
                    fullWidth
                    mt="xs"
                    leftSection={<AppIcon name="download" size={18} />}
                    className={classes.primaryDownloadBtn}
                  >
                    {t("result_modal.btn_download")}
                  </Button>
                ) : null}

                {/* Gambar Referensi (@image) */}
                {(() => {
                  const referenceImages = extractReferenceImages(job.params, job.prompt);
                  if (referenceImages.length === 0) return null;
                  return (
                    <div className={classes.referenceImagesSection}>
                      <Text size="sm" fw={700} c="dimmed" tt="uppercase" lts={0.5} mb={8}>
                        {referenceImages.length > 1 ? t("result_modal.ref_images") : t("result_modal.ref_image_single")}
                      </Text>
                      <div className={classes.referenceGrid}>
                        {referenceImages.map((ref, idx) => {
                          const imgUrl = resolveUploadUrl(ref.url);
                          return (
                            <Tooltip key={idx} label={t("result_modal.ref_tooltip", { tag: ref.tag })} withArrow position="top">
                              <button
                                type="button"
                                onClick={() => setPreviewRef(ref)}
                                className={classes.referenceCard}
                                aria-label={t("result_modal.ref_aria", { tag: ref.tag })}
                              >
                                <img
                                  src={imgUrl}
                                  alt={ref.tag}
                                  className={classes.referenceThumb}
                                />
                                <div className={classes.referenceTagBadge}>
                                  {ref.tag}
                                </div>
                              </button>
                            </Tooltip>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Box Prompt */}
                <div className={classes.promptSection}>
                  <Group justify="space-between" align="center" mb={6}>
                    <Text size="sm" fw={700} c="dimmed" tt="uppercase" lts={0.5}>
                      {t("result_modal.section_prompt")}
                    </Text>
                    <CopyButton value={job.prompt} timeout={2000}>
                      {({ copied, copy }) => (
                        <Tooltip label={copied ? t("common.copied") : t("result_modal.copy_prompt")} withArrow position="left">
                          <ActionIcon
                            variant="subtle"
                            color={copied ? "teal" : "gray"}
                            size="sm"
                            onClick={copy}
                            aria-label={t("result_modal.copy_prompt_aria")}
                          >
                            {copied ? <AppIcon name="check" size={14} /> : <AppIcon name="copy" size={14} />}
                          </ActionIcon>
                        </Tooltip>
                      )}
                    </CopyButton>
                  </Group>
                  <Text size="sm" className={classes.promptParagraph}>
                    {job.prompt}
                  </Text>
                </div>

                {/* Spesifikasi & Metadata Gambar */}
                <div className={classes.metaProperties}>
                  <div className={classes.metaRow}>
                    <Text size="xs" c="dimmed">
                      {t("result_modal.meta_cost")}
                    </Text>
                    <Text size="xs" fw={600}>
                      {t("result_modal.sparks_cost", { cost: job.cost })}
                    </Text>
                  </div>

                  {job.createdAt ? (
                    <div className={classes.metaRow}>
                      <Text size="xs" c="dimmed">
                        {t("result_modal.meta_created")}
                      </Text>
                      <Text size="xs" fw={500}>
                        {formatModalDate(job.createdAt)}
                      </Text>
                    </div>
                  ) : null}

                  {job.output?.availableUntil ? (
                    <div className={classes.metaRow}>
                      <Text size="xs" c="dimmed">
                        {t("result_modal.meta_expires")}
                      </Text>
                      <Text size="xs" fw={500}>
                        {formatModalDateShort(job.output.availableUntil)}
                      </Text>
                    </div>
                  ) : null}
                </div>
              </Stack>
            </ScrollArea>

            {/* Footer ID */}
            <div className={classes.sidebarFooter}>
              <Group justify="space-between" align="center">
                <Text size="xs" c="dimmed" ff="monospace" lineClamp={1}>
                  ID: {job.id}
                </Text>
                <CopyButton value={job.id} timeout={2000}>
                  {({ copied, copy }) => (
                    <Tooltip label={copied ? t("result_modal.id_copied") : t("result_modal.copy_id")} withArrow position="left">
                      <ActionIcon
                        variant="subtle"
                        color={copied ? "teal" : "gray"}
                        size="xs"
                        onClick={copy}
                        aria-label={t("result_modal.copy_id_aria")}
                      >
                        {copied ? <AppIcon name="check" size={13} /> : <AppIcon name="copy" size={13} />}
                      </ActionIcon>
                    </Tooltip>
                  )}
                </CopyButton>
              </Group>
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal Detail Media Referensi saat diklik */}
      <Modal
        opened={Boolean(previewRef)}
        onClose={() => setPreviewRef(null)}
        title={t("result_modal.ref_detail_title")}
        size="lg"
        centered
        zIndex={300}
      >
        {previewRef ? (
          <Stack gap="md">
            <div className={classes.zoomImageContainer}>
              <img
                src={resolveUploadUrl(previewRef.url)}
                alt={previewRef.tag}
                className={classes.zoomImage}
              />
            </div>

            <Paper p="sm" withBorder radius="md">
              <Group justify="space-between" wrap="wrap" gap="sm">
                <div>
                  <Text size="xs" c="dimmed">
                    {t("result_modal.ref_tag")}
                  </Text>
                  <Group gap={6} mt={2}>
                    <Badge size="sm" variant="light" color="green">
                      {previewRef.tag}
                    </Badge>
                  </Group>
                </div>

                <div>
                  <Text size="xs" c="dimmed">
                    {t("result_modal.meta_type")}
                  </Text>
                  <Text size="sm" fw={600}>
                    {t("result_modal.type_image")}
                  </Text>
                </div>
              </Group>
            </Paper>

            <Group justify="flex-end" align="center">
              <Button
                variant="default"
                size="xs"
                onClick={() => setPreviewRef(null)}
              >
                {t("result_modal.btn_close")}
              </Button>
            </Group>
          </Stack>
        ) : null}
      </Modal>
    </>
  );
}
