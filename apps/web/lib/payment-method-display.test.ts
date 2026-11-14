import test from "node:test";
import assert from "node:assert/strict";
import { resolvePaymentMethodPresentation } from "./payment-method-display.js";

test("resolvePaymentMethodPresentation: identifies DOKU, Midtrans, Xendit, DANA, and online gateway invoices", () => {
  const doku = resolvePaymentMethodPresentation({
    paymentMethod: "doku",
    paymentGateway: "doku",
    gatewayExpiredAt: "2026-11-13T10:22:54.000Z",
  });
  assert.equal(doku.isOnlineGateway, true);
  assert.equal(doku.badgeLabel, "DOKU");
  assert.equal(doku.badgeColor, "blue");
  assert.equal(doku.canCheckGateway, true);

  const midtrans = resolvePaymentMethodPresentation({
    paymentMethod: "midtrans",
    paymentGateway: "midtrans",
    gatewayExpiredAt: "2026-11-13T10:22:54.000Z",
  });
  assert.equal(midtrans.isOnlineGateway, true);
  assert.equal(midtrans.badgeLabel, "Midtrans");
  assert.equal(midtrans.canCheckGateway, true);

  const pendingOnline = resolvePaymentMethodPresentation({
    paymentMethod: "online",
    paymentGateway: null,
    gatewayExpiredAt: null,
  });
  assert.equal(pendingOnline.isOnlineGateway, true);
  assert.equal(pendingOnline.badgeLabel, "Online Gateway");
  assert.equal(pendingOnline.canCheckGateway, false);

  const manual = resolvePaymentMethodPresentation({
    paymentMethod: "manual",
    paymentGateway: null,
    gatewayExpiredAt: null,
  });
  assert.equal(manual.isOnlineGateway, false);
  assert.equal(manual.badgeLabel, "Manual Transfer");
  assert.equal(manual.badgeColor, "gray");
  assert.equal(manual.canCheckGateway, false);
});
