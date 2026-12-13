import test from "node:test";
import assert from "node:assert/strict";
import { parseSpicySource, profileActivityMetadata } from "./spicy-source.js";

test("parseSpicySource menerima sumber aktivasi yang dikenal", () => {
  assert.equal(parseSpicySource("error_cta"), "error_cta");
  assert.equal(parseSpicySource("studio_pill"), "studio_pill");
  assert.equal(parseSpicySource("profile"), "profile");
});

test("parseSpicySource mengabaikan nilai tidak valid", () => {
  assert.equal(parseSpicySource("<script>"), undefined);
  assert.equal(parseSpicySource("ERROR_CTA"), undefined);
  assert.equal(parseSpicySource(42), undefined);
  assert.equal(parseSpicySource(null), undefined);
  assert.equal(parseSpicySource(undefined), undefined);
});

test("profileActivityMetadata mencatat sumber hanya saat Spicy diaktifkan", () => {
  assert.deepEqual(profileActivityMetadata(["spicyModeEnabled", "spicyModeAcceptedAt"], "error_cta", true), {
    updatedFields: ["spicyModeEnabled", "spicyModeAcceptedAt"],
    spicyModeSource: "error_cta",
  });
  assert.deepEqual(profileActivityMetadata(["displayName"], "error_cta", true), { updatedFields: ["displayName"] });
});

test("profileActivityMetadata tidak menghitung penonaktifan sebagai aktivasi", () => {
  assert.deepEqual(profileActivityMetadata(["spicyModeEnabled"], "profile", false), { updatedFields: ["spicyModeEnabled"] });
  assert.deepEqual(profileActivityMetadata(["spicyModeEnabled"], "profile", undefined), { updatedFields: ["spicyModeEnabled"] });
});

test("profileActivityMetadata mengabaikan sumber tidak valid atau kosong", () => {
  assert.deepEqual(profileActivityMetadata(["spicyModeEnabled"], "<script>", true), { updatedFields: ["spicyModeEnabled"] });
  assert.deepEqual(profileActivityMetadata(["spicyModeEnabled"], undefined, true), { updatedFields: ["spicyModeEnabled"] });
});
