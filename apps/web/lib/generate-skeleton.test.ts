import assert from "node:assert/strict";
import { test } from "node:test";
import { formatElapsedTime, getEngineStageText } from "./progress-messages.js";

test("formatElapsedTime formats seconds to MM:SS string", () => {
  assert.equal(formatElapsedTime(0), "00:00");
  assert.equal(formatElapsedTime(9), "00:09");
  assert.equal(formatElapsedTime(59), "00:59");
  assert.equal(formatElapsedTime(60), "01:00");
  assert.equal(formatElapsedTime(74), "01:14");
  assert.equal(formatElapsedTime(300), "05:00");
});

test("getEngineStageText returns correct stage copy across timeline", () => {
  assert.equal(getEngineStageText(0), "Menghubungkan ke Cluster Grafis...");
  assert.equal(getEngineStageText(29), "Menghubungkan ke Cluster Grafis...");
  assert.equal(getEngineStageText(30), "Proses Sintesis & Rendering Visual Aktif...");
  assert.equal(getEngineStageText(89), "Proses Sintesis & Rendering Visual Aktif...");
  assert.equal(getEngineStageText(90), "Menyempurnakan Resolusi & Sinkronisasi Berkas...");
  assert.equal(getEngineStageText(180), "Menyempurnakan Resolusi & Sinkronisasi Berkas...");
});
