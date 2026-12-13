import assert from "node:assert/strict";
import test from "node:test";
import {
  effectiveSpicyFilter,
  isJobModelSpicy,
  profileResponseOrThrow,
  resolveSpicyActivationStep,
  shouldOfferSpicyCta,
} from "./spicy-activation.js";

test("resolveSpicyActivationStep: user tanpa tanggal lahir diarahkan ke profil", () => {
  assert.equal(
    resolveSpicyActivationStep({ dateOfBirth: null, spicyModeAcceptedAt: null, spicyModeEnabled: false }),
    "redirect_profile",
  );
});

test("resolveSpicyActivationStep: punya tanggal lahir tapi belum consent membuka modal", () => {
  assert.equal(
    resolveSpicyActivationStep({ dateOfBirth: "1990-01-01", spicyModeAcceptedAt: null, spicyModeEnabled: false }),
    "open_consent",
  );
});

test("resolveSpicyActivationStep: sudah pernah consent langsung diaktifkan tanpa modal", () => {
  assert.equal(
    resolveSpicyActivationStep({ dateOfBirth: "1990-01-01", spicyModeAcceptedAt: "2026-11-01T00:00:00Z", spicyModeEnabled: false }),
    "enable_direct",
  );
});

test("resolveSpicyActivationStep: sudah aktif tidak melakukan apa-apa", () => {
  assert.equal(
    resolveSpicyActivationStep({ dateOfBirth: "1990-01-01", spicyModeAcceptedAt: "2026-11-01T00:00:00Z", spicyModeEnabled: true }),
    "already_enabled",
  );
});

test("shouldOfferSpicyCta: violation di model standar menawarkan Spicy", () => {
  assert.equal(shouldOfferSpicyCta({ errorCode: "W002", modelIsSpicy: false }), true);
  assert.equal(shouldOfferSpicyCta({ errorCode: "PROVIDER_POLICY", modelIsSpicy: false }), true);
});

test("shouldOfferSpicyCta: violation di model spicy tidak menawarkan CTA", () => {
  assert.equal(shouldOfferSpicyCta({ errorCode: "W002", modelIsSpicy: true }), false);
});

test("shouldOfferSpicyCta: error selain moderasi tidak menawarkan CTA", () => {
  assert.equal(shouldOfferSpicyCta({ errorCode: "W003", modelIsSpicy: false }), false);
  assert.equal(shouldOfferSpicyCta({ errorCode: "W004", modelIsSpicy: false }), false);
  assert.equal(shouldOfferSpicyCta({ errorCode: null, modelIsSpicy: false }), false);
  assert.equal(shouldOfferSpicyCta({ errorCode: undefined, modelIsSpicy: false }), false);
});

const catalog = [
  { modelId: "i2i-standard", isSpicy: false },
  { modelId: "i2i-spicy", isSpicy: true },
];

test("isJobModelSpicy: memakai flag isSpicy dari katalog", () => {
  assert.equal(isJobModelSpicy("i2i-spicy", catalog, false), true);
  assert.equal(isJobModelSpicy("i2i-standard", catalog, true), false);
});

test("isJobModelSpicy: model di luar katalog dikenali dari ID opaque", () => {
  assert.equal(isJobModelSpicy("t2i-spicy", catalog, false), true);
  assert.equal(isJobModelSpicy("t2i-standard", catalog, true), false);
});

test("isJobModelSpicy: tanpa modelId memakai fallback filter studio", () => {
  assert.equal(isJobModelSpicy(undefined, catalog, true), true);
  assert.equal(isJobModelSpicy(undefined, catalog, false), false);
});

test("effectiveSpicyFilter: filter spicy tersimpan dipaksa normal bila Spicy Mode nonaktif", () => {
  assert.equal(effectiveSpicyFilter("spicy", false), "normal");
  assert.equal(effectiveSpicyFilter("normal", false), "normal");
  assert.equal(effectiveSpicyFilter("spicy", true), "spicy");
  assert.equal(effectiveSpicyFilter("normal", true), "normal");
});

test("profileResponseOrThrow: respons gagal dilempar agar cache profil bersama tidak tertimpa {}", () => {
  assert.throws(() => profileResponseOrThrow({ ok: false, status: 401, message: "Sesi berakhir" }), /Sesi berakhir/);
  assert.throws(() => profileResponseOrThrow({ ok: true, status: 200, data: {} }));
});

test("profileResponseOrThrow: respons sukses dikembalikan utuh", () => {
  const data = { ok: true, user: { dateOfBirth: "1990-01-01" } };
  assert.equal(profileResponseOrThrow({ ok: true, status: 200, data }), data);
});
