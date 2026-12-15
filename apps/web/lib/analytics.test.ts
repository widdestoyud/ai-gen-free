import assert from "node:assert/strict";
import { test, beforeEach, afterEach } from "node:test";
import {
  getGtmId,
  getGaId,
  isAnalyticsActive,
  pageView,
  trackEvent,
} from "./analytics";

const originalEnv = { ...process.env };

beforeEach(() => {
  process.env = { ...originalEnv };
  // Setup mock browser window environment
  (global as any).window = {
    dataLayer: [],
    gtag: undefined,
  };
  (global as any).document = {
    title: "Test Page Title",
  };
});

afterEach(() => {
  process.env = { ...originalEnv };
  delete (global as any).window;
  delete (global as any).document;
});

test("getGtmId and getGaId return configured environment variables", () => {
  process.env.NEXT_PUBLIC_GTM_ID = "GTM-TEST123";
  process.env.NEXT_PUBLIC_GA_ID = "G-TEST456";

  assert.equal(getGtmId(), "GTM-TEST123");
  assert.equal(getGaId(), "G-TEST456");
  assert.equal(isAnalyticsActive(), true);
});

test("isAnalyticsActive returns false when both IDs are unset", () => {
  delete process.env.NEXT_PUBLIC_GTM_ID;
  delete process.env.NEXT_PUBLIC_GA_ID;

  assert.equal(getGtmId(), "");
  assert.equal(getGaId(), "");
  assert.equal(isAnalyticsActive(), false);
});

test("pageView pushes to dataLayer and calls gtag when both are available", () => {
  let gtagCalledWith: any[] = [];
  (global as any).window.gtag = (...args: any[]) => {
    gtagCalledWith.push(args);
  };

  pageView("/app/generate", "Generate Studio");

  // Verify gtag call
  assert.equal(gtagCalledWith.length, 1);
  assert.deepEqual(gtagCalledWith[0], [
    "event",
    "page_view",
    {
      page_path: "/app/generate",
      page_title: "Generate Studio",
    },
  ]);

  // Verify dataLayer push
  assert.equal((global as any).window.dataLayer.length, 1);
  assert.deepEqual((global as any).window.dataLayer[0], {
    event: "pageview",
    page: "/app/generate",
    page_title: "Generate Studio",
  });
});

test("trackEvent dispatches custom event with params to gtag and dataLayer", () => {
  let gtagEvents: any[] = [];
  (global as any).window.gtag = (...args: any[]) => {
    gtagEvents.push(args);
  };

  trackEvent("generate_image_started", {
    model: "recraft-v3",
    aspectRatio: "1:1",
    sparksCost: 5,
  });

  // Verify gtag
  assert.equal(gtagEvents.length, 1);
  assert.deepEqual(gtagEvents[0], [
    "event",
    "generate_image_started",
    {
      model: "recraft-v3",
      aspectRatio: "1:1",
      sparksCost: 5,
    },
  ]);

  // Verify dataLayer
  assert.equal((global as any).window.dataLayer.length, 1);
  assert.deepEqual((global as any).window.dataLayer[0], {
    event: "generate_image_started",
    model: "recraft-v3",
    aspectRatio: "1:1",
    sparksCost: 5,
  });
});

test("analytics functions do not throw when window is undefined (SSR safety)", () => {
  delete (global as any).window;
  delete (global as any).document;

  assert.doesNotThrow(() => {
    pageView("/app/library");
    trackEvent("click_upload", { fileType: "png" });
  });
});
