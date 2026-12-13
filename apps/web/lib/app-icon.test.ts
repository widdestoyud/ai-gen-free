import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppIcon } from "../components/app-icon/app-icon";
import { OnlinePaymentLogo } from "../components/app-icon/brand-icons";
import { ICON_REGISTRY } from "../components/app-icon/registry";
import type { IconName } from "../components/app-icon/types";

test("ICON_REGISTRY contains valid component definitions for all registered icon names", () => {
  const iconNames: IconName[] = [
    "search",
    "sliders-horizontal",
    "filter-sliders",
    "check",
    "chevron-right",
    "chevron-left",
    "chevron-down",
    "chevron-up",
    "x",
    "close",
    "sparkles",
    "sparkle",
    "refresh-cw",
    "reload",
    "image",
    "video",
    "clock",
    "lock",
    "monitor",
    "resolution",
    "trash",
    "trash-2",
    "zoom-in",
    "zoom-out",
    "zoom-reset",
    "pencil",
    "edit",
    "settings",
    "gear",
    "wand-2",
    "magic-wand",
    "arrow-left",
    "arrow-right",
    "copy",
    "download",
    "layers",
    "media-stack",
    "paintbrush",
    "brush",
    "split",
    "single-image",
    "user",
    "profile",
    "credit-card",
    "billing",
    "shopping-bag",
    "order",
    "globe",
    "more-horizontal",
    "log-out",
    "inbox",
    "cpu",
    "package",
    "activity",
    "external-link",
    "shield-check",
    "upload",
    "eye",
    "eye-off",
    "info",
    "alert-triangle",
    "eraser",
    "undo",
    "redo",
    "plus",
    "sparks-coin",
    "spark-coin",
    "hexagon-coin",
    "google",
    "qris",
    "dana",
    "gopay",
    "shopeepay",
    "virtual-account",
    "bank-transfer",
    "online-payment",
  ];

  for (const name of iconNames) {
    const Component = ICON_REGISTRY[name];
    assert.ok(
      Component,
      `Icon component for "${name}" must exist in ICON_REGISTRY`
    );
    assert.equal(
      typeof Component === "function" || typeof Component === "object",
      true,
      `Icon for "${name}" must be a valid React component`
    );
  }
});

test("AppIcon renders SVG markup with default props", () => {
  const html = renderToStaticMarkup(React.createElement(AppIcon, { name: "search" }));
  assert.ok(html.includes("<svg"), "Must render an <svg> element");
  assert.ok(html.includes('width="18"'), "Must default to width 18");
  assert.ok(html.includes('height="18"'), "Must default to height 18");
  assert.ok(html.includes('aria-hidden="true"'), "Must default to aria-hidden='true'");
});

test("AppIcon respects custom size, strokeWidth, and className", () => {
  const html = renderToStaticMarkup(
    React.createElement(AppIcon, {
      name: "trash",
      size: 24,
      strokeWidth: 2,
      className: "custom-trash-class",
    })
  );
  assert.ok(html.includes('width="24"'), "Must render width 24");
  assert.ok(html.includes('height="24"'), "Must render height 24");
  assert.ok(html.includes('stroke-width="2"'), "Must render stroke-width 2");
  assert.ok(html.includes("custom-trash-class"), "Must include custom className");
});

test("AppIcon accessibility: sets aria-label and removes aria-hidden when label is provided", () => {
  const html = renderToStaticMarkup(
    React.createElement(AppIcon, {
      name: "search",
      "aria-label": "Cari data",
    })
  );
  assert.ok(html.includes('aria-label="Cari data"'), "Must render aria-label");
  assert.ok(!html.includes('aria-hidden="true"'), "Must not have aria-hidden='true' when label is set");
});

test("AppIcon renders brand icons correctly", () => {
  const googleHtml = renderToStaticMarkup(React.createElement(AppIcon, { name: "google", size: 20 }));
  assert.ok(googleHtml.includes("<svg"), "Google icon must render SVG");
  assert.ok(googleHtml.includes("#EA4335"), "Google icon must contain Google red fill");

  const qrisHtml = renderToStaticMarkup(React.createElement(AppIcon, { name: "qris", size: 16 }));
  assert.ok(qrisHtml.includes("<svg"), "QRIS icon must render SVG");

  const sparkCoinHtml = renderToStaticMarkup(React.createElement(AppIcon, { name: "sparks-coin", size: 16 }));
  assert.ok(sparkCoinHtml.includes("polygon"), "Sparks coin must render polygon star");
});

test("AppIcon gracefully returns null for unknown icon name", () => {
  // @ts-expect-error intentionally testing invalid icon name
  const html = renderToStaticMarkup(React.createElement(AppIcon, { name: "non-existent-icon" }));
  assert.equal(html, "", "Must return empty string for unknown icon name");
});

test("OnlinePaymentLogo always renders generic 'Online' label without exposing provider names", () => {
  const gateways = ["dana", "xendit", "doku", "midtrans", "online", undefined];
  for (const gw of gateways) {
    const html = renderToStaticMarkup(React.createElement(OnlinePaymentLogo, { active: true, gateway: gw }));
    assert.ok(html.includes("Online"), `Gateway "${gw}" must render "Online"`);
    assert.ok(!html.includes("DANA"), `Gateway "${gw}" must NOT expose "DANA"`);
    assert.ok(!html.includes("Xendit"), `Gateway "${gw}" must NOT expose "Xendit"`);
    assert.ok(!html.includes("DOKU"), `Gateway "${gw}" must NOT expose "DOKU"`);
    assert.ok(!html.includes("Midtrans"), `Gateway "${gw}" must NOT expose "Midtrans"`);
    assert.ok(html.includes("<svg"), `Gateway "${gw}" must render SVG payment icon`);
  }
});
