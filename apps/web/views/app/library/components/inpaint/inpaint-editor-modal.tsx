"use client";

import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Modal,
  Paper,
  Slider,
  Stack,
  Text,
  Textarea,
  Tooltip,
} from "@mantine/core";
import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { LibraryItem } from "@/hooks/use-library";
import { resolveUploadUrl } from "@/lib/format";
import { requestJson } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { ErrorAlert } from "@/components/error-alert";
import { MaskCanvas, type MaskCanvasRef, type ToolMode } from "./mask-canvas";
import { AppIcon } from "@/components/app-icon";
import classes from "./inpaint-editor.module.css";

type InpaintEditorModalProps = {
  opened: boolean;
  onClose: () => void;
  item: LibraryItem | null;
  onSuccess?: () => void;
};

export function InpaintEditorModal({ opened, onClose, item, onSuccess }: InpaintEditorModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const maskCanvasRef = useRef<MaskCanvasRef>(null);

  const [toolMode, setToolMode] = useState<ToolMode>("brush");
  const [brushSize, setBrushSize] = useState<number>(30);
  const [brushOpacity, setBrushOpacity] = useState<number>(0.65);
  const [prompt, setPrompt] = useState<string>("");

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [hasMask, setHasMask] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleHistoryChange = useCallback(
    (undoAvailable: boolean, redoAvailable: boolean, maskAvailable: boolean) => {
      setCanUndo(undoAvailable);
      setCanRedo(redoAvailable);
      setHasMask(maskAvailable);
    },
    [],
  );

  if (!item || !item.url) return null;
  const imageUrl = resolveUploadUrl(item.url);

  const handleSubmit = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!prompt.trim()) {
      setErrorMsg("Harap masukkan deskripsi perubahan / prompt edit.");
      return;
    }

    const maskDataUrl = maskCanvasRef.current?.getMaskDataUrl();
    if (!maskDataUrl || !hasMask) {
      setErrorMsg("Harap tandai area yang ingin diedit dengan kuas (brush) terlebih dahulu.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await requestJson<{ job_id?: string; id?: string }>("/api/generate/image-edit", {
        method: "POST",
        body: JSON.stringify({
          prompt: prompt.trim(),
          image: item.url || item.id,
          original_image: item.url || item.id,
          mask: maskDataUrl,
          aspectRatio: "1:1",
        }),
      });

      setSuccessMsg("Pekerjaan inpaint berhasil dikirim! Mengalihkan ke studio generate...");
      await queryClient.invalidateQueries({ queryKey: queryKeys.library() });
      await queryClient.invalidateQueries({ queryKey: queryKeys.wallet() });
      await queryClient.invalidateQueries({ queryKey: queryKeys.generatedJobs() });

      if (onSuccess) {
        onSuccess();
      }

      const jobId = res.ok && res.data ? (res.data.job_id || res.data.id) : null;

      setTimeout(() => {
        setIsSubmitting(false);
        onClose();
        router.push(jobId ? `/app/generate?jobId=${encodeURIComponent(jobId)}` : "/app/generate");
      }, 300);
    } catch (err: any) {
      setIsSubmitting(false);
      setErrorMsg(err?.message || "Gagal mengirim permintaan inpaint. Silakan coba lagi.");
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      size="100%"
      centered
      padding={0}
      withCloseButton={false}
      classNames={{
        root: classes.modalRoot,
        inner: classes.modalInner,
        content: classes.modalContent,
        body: classes.modalBody,
      }}
      zIndex={350}
    >
      {/* Modal Header */}
      <div className={classes.modalHeader}>
        <div className={classes.modalTitle}>
          <div className={classes.salmonTag}>
            <span className={classes.salmonDot} />
            <span>Brush Merah Salmon</span>
          </div>
          <span>Edit & Inpaint Gambar</span>
        </div>

        <Group gap="xs">
          <Badge color="violet" variant="light" size="md" leftSection={<AppIcon name="sparkles" size={12} />}>
            10 Sparks
          </Badge>
          <ActionIcon
            variant="subtle"
            color="gray"
            size="md"
            onClick={() => {
              if (!isSubmitting) onClose();
            }}
            aria-label="Tutup Editor"
          >
            ✕
          </ActionIcon>
        </Group>
      </div>

      {/* Editor Body Layout */}
      <div className={classes.editorLayout}>
        {/* Canvas Visual Mask Area */}
        <MaskCanvas
          ref={maskCanvasRef}
          imageUrl={imageUrl}
          toolMode={toolMode}
          brushSize={brushSize}
          brushOpacity={brushOpacity}
          onHistoryChange={handleHistoryChange}
        />

        {/* Control Sidebar */}
        <div className={classes.controlSidebar}>
          <div className={classes.sidebarContent}>
            {/* Alat Kuas & Penghapus */}
            <div>
              <div className={classes.sectionHeading}>Alat Gambar</div>
              <div className={classes.toolGroup}>
                <button
                  type="button"
                  className={`${classes.toolBtn} ${toolMode === "brush" ? classes.toolBtnActive : ""}`}
                  onClick={() => setToolMode("brush")}
                >
                  <AppIcon name="paintbrush" size={15} />
                  <span>Kuas (Mask)</span>
                </button>
                <button
                  type="button"
                  className={`${classes.toolBtn} ${toolMode === "eraser" ? classes.toolBtnEraserActive : ""}`}
                  onClick={() => setToolMode("eraser")}
                >
                  <AppIcon name="eraser" size={15} />
                  <span>Penghapus</span>
                </button>
              </div>
            </div>

            {/* Pengaturan Ukuran Brush */}
            <div className={classes.sliderRow}>
              <div className={classes.sliderHeader}>
                <span>Ukuran Brush</span>
                <span className={classes.sliderValue}>{brushSize}px</span>
              </div>
              <Slider
                value={brushSize}
                onChange={setBrushSize}
                min={6}
                max={100}
                step={2}
                color="salmon"
                size="sm"
                styles={{
                  bar: { backgroundColor: "#fa8072" },
                  thumb: { borderColor: "#fa8072" },
                }}
              />
            </div>

            {/* Pengaturan Opacity Brush */}
            <div className={classes.sliderRow}>
              <div className={classes.sliderHeader}>
                <span>Opacity Tampilan</span>
                <span className={classes.sliderValue}>{Math.round(brushOpacity * 100)}%</span>
              </div>
              <Slider
                value={brushOpacity}
                onChange={setBrushOpacity}
                min={0.1}
                max={1.0}
                step={0.05}
                color="salmon"
                size="sm"
                styles={{
                  bar: { backgroundColor: "#fa8072" },
                  thumb: { borderColor: "#fa8072" },
                }}
              />
            </div>

            {/* Quick Actions: Undo, Redo, Clear */}
            <div>
              <div className={classes.sectionHeading}>Riwayat & Mask</div>
              <div className={classes.quickActionsRow}>
                <Button
                  variant="default"
                  size="xs"
                  className={classes.actionBtn}
                  disabled={!canUndo}
                  onClick={() => maskCanvasRef.current?.undo()}
                  leftSection={<AppIcon name="undo" size={13} />}
                >
                  Undo
                </Button>
                <Button
                  variant="default"
                  size="xs"
                  className={classes.actionBtn}
                  disabled={!canRedo}
                  onClick={() => maskCanvasRef.current?.redo()}
                  leftSection={<AppIcon name="redo" size={13} />}
                >
                  Redo
                </Button>
                <Button
                  variant="subtle"
                  color="red"
                  size="xs"
                  className={classes.actionBtn}
                  disabled={!hasMask && !canUndo}
                  onClick={() => maskCanvasRef.current?.clearMask()}
                  leftSection={<AppIcon name="trash" size={13} />}
                >
                  Hapus
                </Button>
              </div>
            </div>

            {/* Input Prompt Edit / Inpainting */}
            <Stack gap={6}>
              <div className={classes.sectionHeading}>Instruksi Edit (Prompt)</div>
              <Textarea
                placeholder="Contoh: ganti baju menjadi gaun merah, hilangkan objek kacamata, ubah latar belakang menjadi pantai..."
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.currentTarget.value)}
                className={classes.promptTextarea}
              />
            </Stack>

            {errorMsg ? <ErrorAlert message={errorMsg} /> : null}

            {successMsg ? (
              <Paper
                p="xs"
                radius="md"
                style={{
                  background: "rgba(34, 197, 94, 0.15)",
                  border: "1px solid rgba(34, 197, 94, 0.3)",
                }}
              >
                <Text size="xs" c="green.3" fw={500}>
                  {successMsg}
                </Text>
              </Paper>
            ) : null}
          </div>

          {/* Footer Submit */}
          <div className={classes.sidebarFooter}>
            <Button
              className={classes.submitBtn}
              size="md"
              fullWidth
              loading={isSubmitting}
              onClick={handleSubmit}
              leftSection={<AppIcon name="sparkles" size={16} />}
            >
              Mulai Inpaint (10 Sparks)
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
