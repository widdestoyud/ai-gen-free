import assert from "node:assert/strict";
import test from "node:test";
import { resolveSpicyActivationStep, shouldOfferSpicyCta } from "./spicy-activation.js";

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
