import test from "node:test";
import assert from "node:assert/strict";
import {
  resolvePaymentMethodPresentation,
  getNextExpiryDelayMs,
  formatInvoiceMethodForCsv,
} from "./payment-method-display.js";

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

test("getNextExpiryDelayMs: computes earliest future expiry delay for unpaid invoices", () => {
  const now = Date.parse("2026-11-13T10:20:00.000Z");
  const delay = getNextExpiryDelayMs(
    [
      { status: "paid", gatewayExpiredAt: "2026-11-13T10:21:00.000Z" },
      { status: "unpaid", gatewayExpiredAt: "2026-11-13T10:22:54.000Z" },
      { status: "unpaid", gatewayExpiredAt: "2026-11-13T10:31:59.000Z" },
    ],
    now,
  );
  assert.equal(delay, 174_500); // 174,000ms + 500ms buffer
  assert.equal(getNextExpiryDelayMs([{ status: "expired", gatewayExpiredAt: "2026-11-13T10:22:54.000Z" }], now), null);
});

test("formatInvoiceMethodForCsv: formats online provider when paymentChannel is not yet populated", () => {
  assert.equal(
    formatInvoiceMethodForCsv({ paymentMethod: "doku", paymentGateway: "doku", gateway: { paymentChannel: null } }),
    "DOKU",
  );
  assert.equal(
    formatInvoiceMethodForCsv({ paymentMethod: "doku", paymentGateway: "doku", gateway: { paymentChannel: "VIRTUAL_ACCOUNT_BCA" } }),
    "DOKU (VIRTUAL_ACCOUNT_BCA)",
  );
  assert.equal(
    formatInvoiceMethodForCsv({ paymentMethod: "manual", paymentGateway: null, gateway: null }),
    "Manual Transfer",
  );
});

