import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  getStoredStudioConfig,
  setStoredStudioConfig,
  isValidStudioAspect,
  GENERATE_STUDIO_CONFIG_STORAGE_KEY,
  setPendingRemix,
  consumePendingRemix,
  clearPendingRemix,
  PENDING_REMIX_STORAGE_KEY,
  type StoredStudioConfig,
  type PendingStudioRemix,
} from "./studio-config";
import { STUDIO_ASPECTS } from "./aspect-ratio";

describe("Generate Studio Config Persistence", () => {
  let mockStorage: Record<string, string> = {};
  let mockSessionStorage: Record<string, string> = {};

  beforeEach(() => {
    mockStorage = {};
    mockSessionStorage = {};
    (globalThis as any).window = {
      localStorage: {
        getItem: (key: string) => mockStorage[key] ?? null,
        setItem: (key: string, value: string) => {
          mockStorage[key] = value;
        },
        removeItem: (key: string) => {
          delete mockStorage[key];
        },
        clear: () => {
          mockStorage = {};
        },
      },
      sessionStorage: {
        getItem: (key: string) => mockSessionStorage[key] ?? null,
        setItem: (key: string, value: string) => {
          mockSessionStorage[key] = value;
        },
        removeItem: (key: string) => {
          delete mockSessionStorage[key];
        },
        clear: () => {
          mockSessionStorage = {};
        },
      },
    };
  });

  it("returns empty object when storage is empty", () => {
    const config = getStoredStudioConfig();
    assert.deepEqual(config, {});
  });

  it("persists imageAspectRatio across updates and reads it back", () => {
    setStoredStudioConfig({ imageAspectRatio: "9:16" });
    const config = getStoredStudioConfig();
    assert.equal(config.imageAspectRatio, "9:16");
    assert.ok(isValidStudioAspect(config.imageAspectRatio!));
  });

  it("persists videoAspectRatio, videoDuration, and videoResolution independently", () => {
    setStoredStudioConfig({
      mediaType: "video",
      videoAspectRatio: "16:9",
      videoDuration: "10s",
      videoResolution: "720p",
    });

    const config = getStoredStudioConfig();
    assert.equal(config.mediaType, "video");
    assert.equal(config.videoAspectRatio, "16:9");
    assert.equal(config.videoDuration, "10s");
    assert.equal(config.videoResolution, "720p");
  });

  it("merges partial updates without overwriting previous selections", () => {
    setStoredStudioConfig({ imageAspectRatio: "9:16" });
    setStoredStudioConfig({ videoAspectRatio: "1:1" });
    setStoredStudioConfig({ videoDuration: "15s" });

    const config = getStoredStudioConfig();
    assert.equal(config.imageAspectRatio, "9:16");
    assert.equal(config.videoAspectRatio, "1:1");
    assert.equal(config.videoDuration, "15s");
  });

  it("validates STUDIO_ASPECTS correctly", () => {
    assert.equal(isValidStudioAspect("9:16"), true);
    assert.equal(isValidStudioAspect("16:9"), true);
    assert.equal(isValidStudioAspect("1:1"), true);
    assert.equal(isValidStudioAspect("2:3"), true);
    assert.equal(isValidStudioAspect("3:2"), true);
    assert.equal(isValidStudioAspect("unknown_ratio"), false);
  });

  it("handles corrupted JSON in localStorage safely without throwing", () => {
    mockStorage[GENERATE_STUDIO_CONFIG_STORAGE_KEY] = "{ invalid json ...";
    const config = getStoredStudioConfig();
    assert.deepEqual(config, {});
  });

  it("stores, consumes, and clears pending remix in sessionStorage", () => {
    assert.equal(consumePendingRemix(), null);

    setPendingRemix({
      prompt: "Cinematic portrait of neon cyberpunk",
      modelId: "t2i-standard",
      mediaType: "image",
      aspectRatio: "3:2",
    });

    const remix = consumePendingRemix();
    assert.ok(remix);
    assert.equal(remix.prompt, "Cinematic portrait of neon cyberpunk");
    assert.equal(remix.modelId, "t2i-standard");
    assert.equal(remix.mediaType, "image");
    assert.equal(remix.aspectRatio, "3:2");

    // Once consumed, subsequent read is null (one-time consumption)
    assert.equal(consumePendingRemix(), null);
  });

  it("discards expired pending remix older than 30 minutes", () => {
    const expiredTs = Date.now() - 31 * 60 * 1000;
    setPendingRemix({
      prompt: "Old prompt",
      modelId: "video-standard",
      mediaType: "video",
      aspectRatio: "16:9",
      ts: expiredTs,
    });

    assert.equal(consumePendingRemix(), null);
  });

  it("clearPendingRemix removes pending remix without returning it", () => {
    setPendingRemix({
      prompt: "To be cleared",
      modelId: "t2i-standard",
      mediaType: "image",
      aspectRatio: "1:1",
    });

    clearPendingRemix();
    assert.equal(consumePendingRemix(), null);
  });
});
