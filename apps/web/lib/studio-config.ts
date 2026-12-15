import { STUDIO_ASPECTS, type AspectRatioId } from "./aspect-ratio";

export const GENERATE_STUDIO_CONFIG_STORAGE_KEY = "satulabs_generate_studio_config_v1";

export interface StoredStudioConfig {
  mediaType?: "image" | "video";
  imageAspectRatio?: string;
  videoAspectRatio?: string;
  videoDuration?: "6s" | "10s" | "15s";
  videoResolution?: "480p" | "720p" | "1080p";
  spicyFilter?: "normal" | "spicy";
}

export function isValidStudioAspect(aspect: string): boolean {
  return STUDIO_ASPECTS.some((item) => item.value === aspect);
}

export function getStoredStudioConfig(): StoredStudioConfig {
  if (typeof window === "undefined" || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(GENERATE_STUDIO_CONFIG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export function setStoredStudioConfig(update: Partial<StoredStudioConfig>): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const current = getStoredStudioConfig();
    const next = { ...current, ...update };
    window.localStorage.setItem(GENERATE_STUDIO_CONFIG_STORAGE_KEY, JSON.stringify(next));
  } catch {}
}

export interface PendingStudioRemix {
  prompt: string;
  modelId: "t2i-standard" | "i2i-standard" | "video-standard" | "image-upscale" | "image-inpaint";
  mediaType: "image" | "video";
  aspectRatio: "1:1" | "3:2" | "2:3" | "16:9" | "9:16";
  ts: number;
}

export const PENDING_REMIX_STORAGE_KEY = "satulabs:pending_remix";
export const PENDING_REMIX_TTL_MS = 30 * 60 * 1000; // 30 minutes

export function setPendingRemix(remix: Omit<PendingStudioRemix, "ts"> & { ts?: number }): void {
  if (typeof window === "undefined" || !window.sessionStorage) return;
  try {
    const payload: PendingStudioRemix = {
      ...remix,
      ts: remix.ts ?? Date.now(),
    };
    window.sessionStorage.setItem(PENDING_REMIX_STORAGE_KEY, JSON.stringify(payload));
  } catch {}
}

export function consumePendingRemix(): PendingStudioRemix | null {
  if (typeof window === "undefined" || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_REMIX_STORAGE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_REMIX_STORAGE_KEY);
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof parsed.prompt === "string" &&
      typeof parsed.ts === "number" &&
      Date.now() - parsed.ts <= PENDING_REMIX_TTL_MS
    ) {
      return parsed as PendingStudioRemix;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPendingRemix(): void {
  if (typeof window === "undefined" || !window.sessionStorage) return;
  try {
    window.sessionStorage.removeItem(PENDING_REMIX_STORAGE_KEY);
  } catch {}
}
