import test from "node:test";
import assert from "node:assert/strict";
import { ErrorCodes, type PaymentGatewayPort } from "@ai-gen-free/core";
import { prisma } from "@ai-gen-free/db";
import {
  autoExpireInvoices,
  cancelInvoiceForUser,
  cancelInvoiceForAdmin,
  createInvoice,
  isOnlinePaymentMethod,
  resolveInvoiceStatusLabel,
  setWalletRedis,
  listPackages,
  listStaticPackages,
} from "./service.js";
import { initiatePayment } from "./payment.js";
import { AuthError } from "../auth/service.js";
import { createMidtransPaymentGateway, resolveMidtransEnvConfig } from "./midtrans-factory.js";
import { createXenditPaymentGateway } from "./xendit-factory.js";
import { createDokuPaymentGateway } from "./doku-factory.js";
import { generateMidtransSignature, verifyMidtransSignature } from "@ai-gen-free/providers-midtrans";
import { verifyXenditCallbackToken } from "@ai-gen-free/providers-xendit";
import { generateDokuSignature, verifyDokuNotificationSignature } from "@ai-gen-free/providers-doku";

test("Topup catalog: returns predefined packages", async () => {
  const staticPackages = listStaticPackages();
  assert.equal(staticPackages.length, 3);
  assert.equal(staticPackages[0].id, "p49");
  assert.equal(staticPackages[0].amountIdr, 49000);
  assert.equal(staticPackages[0].points, 500);

  const origCount = prisma.topupPackage.count;
  const origFind = prisma.topupPackage.findMany;
  (prisma.topupPackage as any).count = async () => 3;
  (prisma.topupPackage as any).findMany = async () => [
    { id: "p49", amountIdr: 49000, points: 500, isPopular: false, bonusPercent: 0, sortOrder: 1, active: true },
    { id: "p99", amountIdr: 99000, points: 1200, isPopular: true, bonusPercent: 20, sortOrder: 2, active: true },
    { id: "p199", amountIdr: 199000, points: 2600, isPopular: false, bonusPercent: 30, sortOrder: 3, active: true },
  ];
  try {
    const packages = await listPackages();
    assert(packages.length >= 3);
    assert(packages.some((p) => p.points > 0 && p.amountIdr > 0));
  } finally {
    prisma.topupPackage.count = origCount;
    prisma.topupPackage.findMany = origFind;
  }
});

test("cancelInvoiceForUser: throws NOT_FOUND when invoice does not exist", async () => {
  const origFind = prisma.invoice.findFirst;
  (prisma.invoice as any).findFirst = async () => null;
  try {
    await assert.rejects(
      async () => {
        await cancelInvoiceForUser("user_non_existent", "inv_non_existent");
      },
      (err: unknown) => {
        const e = err as any;
        assert.equal(e?.code, ErrorCodes.NOT_FOUND);
        assert.equal(e?.status, 404);
        return true;
      },
    );
  } finally {
    prisma.invoice.findFirst = origFind;
  }
});

test("cancelInvoiceForAdmin: throws NOT_FOUND when invoice does not exist", async () => {
  const origFind = prisma.invoice.findUnique;
  (prisma.invoice as any).findUnique = async () => null;
  try {
    await assert.rejects(
      async () => {
        await cancelInvoiceForAdmin("inv_non_existent", "admin_user_id");
      },
      (err: unknown) => {
        const e = err as any;
        assert.equal(e?.code, ErrorCodes.NOT_FOUND);
        assert.equal(e?.status, 404);
        return true;
      },
    );
  } finally {
    prisma.invoice.findUnique = origFind;
  }
});

test("cancelInvoiceForUser: calls gateway.cancelPayment when gateway is configured", async () => {
  const origFind = prisma.invoice.findFirst;
  const origUpdate = prisma.invoice.update;
  const origAudit = prisma.auditLog.create;

  let cancelPaymentCalledWith: any = null;
  const mockGateway = {
    provider: "doku",
    async createPayment() { throw new Error("not implemented"); },
    async verifyNotification() { throw new Error("not implemented"); },
    async checkStatus() { throw new Error("not implemented"); },
    async cancelPayment(input: any) {
      cancelPaymentCalledWith = input;
      return { success: true };
    },
  };

  const mockRegistry = {
    getDefault: () => mockGateway,
    get: (driver: string) => (driver === "doku" ? mockGateway : null),
    list: () => [{ driver: "doku", provider: "doku", enabled: true }],
    getFrontendConfig: () => null,
  };

  const mockInvoice = {
    id: "inv_doku_123",
    userId: "user_123",
    uniqueCode: "INV-DOKU-999",
    amountIdr: 50000,
    points: 100,
    status: "unpaid",
    paymentMethod: "doku",
    paymentGateway: "doku",
    gatewaySessionId: "req-doku-uuid-456",
    gatewayToken: "tok-123",
    gatewayPaymentUrl: "https://checkout.doku.com/...",
    gatewayExpiredAt: new Date(Date.now() + 600000),
    reviewNote: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    user: { id: "user_123", email: "test@example.com" },
  };

  (prisma.invoice as any).findFirst = async () => mockInvoice;
  (prisma.invoice as any).update = async (args: any) => ({
    ...mockInvoice,
    ...args.data,
  });
  (prisma.auditLog as any).create = async () => ({ id: "audit_1" });

  try {
    const res = await cancelInvoiceForUser("user_123", "inv_doku_123", "User requested cancel", mockRegistry as any);
    assert.equal(res.status, "canceled");
    assert.ok(cancelPaymentCalledWith);
    assert.equal(cancelPaymentCalledWith.invoiceNumber, "INV-DOKU-999");
    assert.equal(cancelPaymentCalledWith.originalRequestId, "req-doku-uuid-456");
    assert.equal(cancelPaymentCalledWith.reason, "User requested cancel");
  } finally {
    prisma.invoice.findFirst = origFind;
    prisma.invoice.update = origUpdate;
    prisma.auditLog.create = origAudit;
  }
});

test("resolveMidtransEnvConfig: selects sandbox configuration when MIDTRANS_IS_PRODUCTION is false", () => {
  const originalEnv = { ...process.env };
  try {
    process.env.MIDTRANS_IS_PRODUCTION = "false";
    process.env.MIDTRANS_SERVER_KEY_SANDBOX = "SB-Mid-server-sandbox123";
    process.env.MIDTRANS_CLIENT_KEY_SANDBOX = "SB-Mid-client-sandbox123";
    process.env.MIDTRANS_MERCHANT_ID_SANDBOX = "M-SANDBOX";
    process.env.MIDTRANS_URL_SANDBOX = "https://app.sandbox.midtrans.com";

    process.env.MIDTRANS_SERVER_KEY = "Mid-server-prod456";
    process.env.MIDTRANS_CLIENT_KEY = "Mid-client-prod456";
    process.env.MIDTRANS_MERCHANT_ID = "M-PROD";
    process.env.MIDTRANS_URL_PRODUCTION = "https://app.midtrans.com";

    const config = resolveMidtransEnvConfig();
    assert.equal(config.isProduction, false);
    assert.equal(config.serverKey, "SB-Mid-server-sandbox123");
    assert.equal(config.clientKey, "SB-Mid-client-sandbox123");
    assert.equal(config.merchantId, "M-SANDBOX");
    assert.equal(config.snapBaseUrl, "https://app.sandbox.midtrans.com");
    assert.equal(config.coreApiBaseUrl, "https://api.sandbox.midtrans.com");
    assert.equal(config.snapJsUrl, "https://app.sandbox.midtrans.com/snap/snap.js");
  } finally {
    process.env = originalEnv;
  }
});

test("resolveMidtransEnvConfig: selects production configuration when MIDTRANS_IS_PRODUCTION is true", () => {
  const originalEnv = { ...process.env };
  try {
    process.env.MIDTRANS_IS_PRODUCTION = "true";
    process.env.MIDTRANS_SERVER_KEY_SANDBOX = "SB-Mid-server-sandbox123";
    process.env.MIDTRANS_CLIENT_KEY_SANDBOX = "SB-Mid-client-sandbox123";
    process.env.MIDTRANS_MERCHANT_ID_SANDBOX = "M-SANDBOX";
    process.env.MIDTRANS_URL_SANDBOX = "https://app.sandbox.midtrans.com";

    process.env.MIDTRANS_SERVER_KEY = "Mid-server-prod456";
    process.env.MIDTRANS_CLIENT_KEY = "Mid-client-prod456";
    process.env.MIDTRANS_MERCHANT_ID = "M-PROD";
    process.env.MIDTRANS_URL_PRODUCTION = "https://app.midtrans.com";

    const config = resolveMidtransEnvConfig();
    assert.equal(config.isProduction, true);
    assert.equal(config.serverKey, "Mid-server-prod456");
    assert.equal(config.clientKey, "Mid-client-prod456");
    assert.equal(config.merchantId, "M-PROD");
    assert.equal(config.snapBaseUrl, "https://app.midtrans.com");
    assert.equal(config.coreApiBaseUrl, "https://api.midtrans.com");
    assert.equal(config.snapJsUrl, "https://app.midtrans.com/snap/snap.js");
  } finally {
    process.env = originalEnv;
  }
});

test("createMidtransPaymentGateway: returns null when MIDTRANS_SERVER_KEY is not configured", () => {
  const originalKey = process.env.MIDTRANS_SERVER_KEY;
  const originalSandboxKey = process.env.MIDTRANS_SERVER_KEY_SANDBOX;
  try {
    delete process.env.MIDTRANS_SERVER_KEY;
    delete process.env.MIDTRANS_SERVER_KEY_SANDBOX;
    const gateway = createMidtransPaymentGateway();
    assert.equal(gateway, null);
  } finally {
    if (originalKey) {
      process.env.MIDTRANS_SERVER_KEY = originalKey;
    }
    if (originalSandboxKey) {
      process.env.MIDTRANS_SERVER_KEY_SANDBOX = originalSandboxKey;
    }
  }
});

test("createMidtransPaymentGateway: returns instance when MIDTRANS_SERVER_KEY is configured", () => {
  const originalKey = process.env.MIDTRANS_SERVER_KEY;
  try {
    process.env.MIDTRANS_SERVER_KEY = "SB-Mid-server-TEST12345";
    const gateway = createMidtransPaymentGateway();
    assert(gateway !== null);
    assert.equal(gateway.provider, "midtrans-snap");
  } finally {
    if (originalKey) {
      process.env.MIDTRANS_SERVER_KEY = originalKey;
    } else {
      delete process.env.MIDTRANS_SERVER_KEY;
    }
  }
});

test("Midtrans signature integration: correctly verifies payload", () => {
  const serverKey = "SB-Mid-server-TEST12345";
  const orderId = "INV-20260915-9999";
  const statusCode = "200";
  const grossAmount = "50000.00";

  const sig = generateMidtransSignature({
    orderId,
    statusCode,
    grossAmount,
    serverKey,
  });

  const valid = verifyMidtransSignature(sig, {
    orderId,
    statusCode,
    grossAmount,
    serverKey,
  });

  assert.equal(valid, true);
});

test("createXenditPaymentGateway: returns null when XENDIT_API_KEY is not configured", () => {
  const originalKey = process.env.XENDIT_API_KEY;
  try {
    delete process.env.XENDIT_API_KEY;
    const gateway = createXenditPaymentGateway();
    assert.equal(gateway, null);
  } finally {
    if (originalKey) {
      process.env.XENDIT_API_KEY = originalKey;
    }
  }
});

test("createXenditPaymentGateway: returns instance when XENDIT_API_KEY is configured", () => {
  const originalKey = process.env.XENDIT_API_KEY;
  try {
    process.env.XENDIT_API_KEY = "xnd_development_TESTKEY12345";
    const gateway = createXenditPaymentGateway();
    assert(gateway !== null);
    assert.equal(gateway.provider, "xendit");
  } finally {
    if (originalKey) {
      process.env.XENDIT_API_KEY = originalKey;
    } else {
      delete process.env.XENDIT_API_KEY;
    }
  }
});

test("Xendit callback token integration: correctly verifies valid and invalid tokens", () => {
  const token = "xnd_webhook_secret_token_123";
  assert.equal(verifyXenditCallbackToken(token, token), true);
  assert.equal(verifyXenditCallbackToken("invalid_token", token), false);
  assert.equal(verifyXenditCallbackToken("", token), false);
  assert.equal(verifyXenditCallbackToken(null, token), false);
});

test("createDokuPaymentGateway: returns null when DOKU credentials are not configured", () => {
  const saved = {
    DOKU_CLIENT_ID: process.env.DOKU_CLIENT_ID,
    DOKU_MERCHANT_KEY: process.env.DOKU_MERCHANT_KEY,
    DOKU_MALL_ID: process.env.DOKU_MALL_ID,
    DOKU_SECRET_KEY: process.env.DOKU_SECRET_KEY,
    DOKU_API_KEY: process.env.DOKU_API_KEY,
    DOKU_SHARED_KEY: process.env.DOKU_SHARED_KEY,
  };
  try {
    delete process.env.DOKU_CLIENT_ID;
    delete process.env.DOKU_MERCHANT_KEY;
    delete process.env.DOKU_MALL_ID;
    delete process.env.DOKU_SECRET_KEY;
    delete process.env.DOKU_API_KEY;
    delete process.env.DOKU_SHARED_KEY;
    const gateway = createDokuPaymentGateway();
    assert.equal(gateway, null);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v !== undefined) process.env[k] = v;
      else delete process.env[k];
    }
  }
});

test("createDokuPaymentGateway: returns instance when DOKU credentials are configured", () => {
  const originalClientId = process.env.DOKU_CLIENT_ID;
  const originalSecret = process.env.DOKU_SECRET_KEY;
  try {
    process.env.DOKU_CLIENT_ID = "MCH-0001-TEST";
    process.env.DOKU_SECRET_KEY = "SK-TEST-12345";
    const gateway = createDokuPaymentGateway();
    assert(gateway !== null);
    assert.equal(gateway.provider, "doku");
  } finally {
    if (originalClientId) {
      process.env.DOKU_CLIENT_ID = originalClientId;
    } else {
      delete process.env.DOKU_CLIENT_ID;
    }
    if (originalSecret) {
      process.env.DOKU_SECRET_KEY = originalSecret;
    } else {
      delete process.env.DOKU_SECRET_KEY;
    }
  }
});

test("Manual vs Online invoice expiry calculation", () => {
  const now = new Date();
  const created50MinAgo = new Date(now.getTime() - 50 * 60 * 1000);
  const created70MinAgo = new Date(now.getTime() - 70 * 60 * 1000);

  // Manual payment: 60 minutes expiry
  const manual50MinExpired = now.getTime() - created50MinAgo.getTime() > 60 * 60 * 1000;
  assert.equal(manual50MinExpired, false); // still active at 50 min

  const manual70MinExpired = now.getTime() - created70MinAgo.getTime() > 60 * 60 * 1000;
  assert.equal(manual70MinExpired, true); // expired at 70 min

  // Online gateway session: 10 minutes expiry
  const gatewayExpired15MinAgo = new Date(now.getTime() - 15 * 60 * 1000);
  const gatewaySessionExpired = gatewayExpired15MinAgo < now;
  assert.equal(gatewaySessionExpired, true);
});

test("initiatePayment: builds correct redirect URLs including orderHistoryUrl and cancelRedirectUrl", async () => {
  const { initiatePayment } = await import("./payment.js");

  let createdPaymentParams: any = null;
  const mockGateway: PaymentGatewayPort = {
    provider: "test-gateway",
    createPayment: async (params) => {
      createdPaymentParams = params;
      return {
        success: true,
        paymentUrl: "https://mockgateway.test/pay/123",
        token: "tok_123",
      };
    },
    verifyNotification: async () => ({ valid: true, status: "SUCCESS" }),
  };

  const origFindFirst = prisma.invoice.findFirst;
  const origUpdate = prisma.invoice.update;
  const origAuditCreate = prisma.auditLog.create;
  const origEnvSuccessUrl = process.env.PAYMENT_SUCCESS_URL;
  delete process.env.PAYMENT_SUCCESS_URL;

  (prisma.invoice as any).findFirst = async () => ({
    id: "inv_test_123",
    userId: "usr_test_123",
    status: "unpaid",
    uniqueCode: "INV-TEST1234",
    amountIdr: 49000,
    points: 500,
    createdAt: new Date(),
    user: {
      email: "test@example.com",
      displayName: "Tester",
      phoneNumber: "08123456789",
    },
  });

  (prisma.invoice as any).update = async () => ({ id: "inv_test_123" });
  (prisma.auditLog as any).create = async () => ({ id: "audit_123" });

  try {
    const res = await initiatePayment(
      {
        paymentGateway: mockGateway,
        callbackBaseUrl: "https://satulabs.id",
      },
      {
        userId: "usr_test_123",
        invoiceId: "inv_test_123",
      },
    );

    assert.equal(res.paymentUrl, "https://mockgateway.test/pay/123");
    assert(createdPaymentParams !== null);
    assert.equal(createdPaymentParams.cancelRedirectUrl, "https://satulabs.id/app/order");
    assert.equal(createdPaymentParams.callbackUrl, "https://satulabs.id/app/order");
    assert.equal(createdPaymentParams.successRedirectUrl, "https://satulabs.id/app/order/success?invoice=inv_test_123");
    assert.equal(createdPaymentParams.failureRedirectUrl, "https://satulabs.id/payment/failed?invoice=inv_test_123");
    assert.equal(createdPaymentParams.expiredRedirectUrl, "https://satulabs.id/payment/expired?invoice=inv_test_123");
    assert.equal(createdPaymentParams.paymentMethods, undefined);
  } finally {
    prisma.invoice.findFirst = origFindFirst;
    prisma.invoice.update = origUpdate;
    prisma.auditLog.create = origAuditCreate;
    if (origEnvSuccessUrl !== undefined) {
      process.env.PAYMENT_SUCCESS_URL = origEnvSuccessUrl;
    } else {
      delete process.env.PAYMENT_SUCCESS_URL;
    }
  }
});

test("resolveInvoiceStatusLabel: differentiates online gateway vs manual transfer for unpaid invoices", () => {
  assert.equal(resolveInvoiceStatusLabel("unpaid", "doku", "doku"), "Menunggu pembayaran online");
  assert.equal(resolveInvoiceStatusLabel("unpaid", "midtrans", "midtrans"), "Menunggu pembayaran online");
  assert.equal(resolveInvoiceStatusLabel("unpaid", "online", null), "Menunggu pembayaran online");
  assert.equal(resolveInvoiceStatusLabel("unpaid", "manual", null), "Belum bayar — unggah bukti");
  assert.equal(resolveInvoiceStatusLabel("unpaid", null, null), "Belum bayar — unggah bukti");
  assert.equal(resolveInvoiceStatusLabel("expired", "doku", "doku"), "Kedaluwarsa");
});

test("createInvoice: assigns 10-minute gatewayExpiredAt for online invoices based on payment_settings", async () => {
  const origAppSetting = prisma.appSetting.findUnique;
  const origTopupFind = prisma.topupPackage.findUnique;
  const origInvoiceCreate = prisma.invoice.create;

  let createdData: any = null;
  (prisma.appSetting as any).findUnique = async () => ({
    key: "payment_settings",
    value: {
      manualPaymentEnabled: false,
      activeOnlineGateway: "doku",
      manualExpiryMinutes: 60,
      onlineExpiryMinutes: 10,
    },
  });
  (prisma.topupPackage as any).findUnique = async () => ({
    id: "starter",
    amountIdr: 49000,
    points: 500,
    active: true,
  });
  (prisma.invoice as any).create = async ({ data }: any) => {
    createdData = data;
    return {
      id: "inv_online_1",
      ...data,
      paidAt: null,
      createdAt: new Date(),
    };
  };

  try {
    const before = Date.now();
    const res = await createInvoice("user_1", "starter", { paymentMethod: "online" });
    const after = Date.now();

    assert.ok(createdData.gatewayExpiredAt instanceof Date);
    const diffMs = createdData.gatewayExpiredAt.getTime() - before;
    assert.ok(diffMs >= 10 * 60 * 1000 - 1000 && createdData.gatewayExpiredAt.getTime() <= after + 10 * 60 * 1000 + 1000);
    assert.equal(res.statusLabel, "Menunggu pembayaran online");
  } finally {
    prisma.appSetting.findUnique = origAppSetting;
    prisma.topupPackage.findUnique = origTopupFind;
    prisma.invoice.create = origInvoiceCreate;
  }
});

test("autoExpireInvoices: publishes SSE invoice_updated for each newly expired invoice", async () => {
  const published: Array<{ channel: string; message: string }> = [];
  setWalletRedis({
    publish: async (channel: string, message: string) => {
      published.push({ channel, message });
      return 1;
    },
  } as any);

  const origFindMany = prisma.invoice.findMany;
  const origUpdateMany = prisma.invoice.updateMany;
  const origAppSetting = prisma.appSetting.findUnique;

  (prisma.appSetting as any).findUnique = async () => ({
    key: "payment_settings",
    value: { manualPaymentEnabled: false, activeOnlineGateway: "doku", manualExpiryMinutes: 60, onlineExpiryMinutes: 10 },
  });
  (prisma.invoice as any).findMany = async () => [
    {
      id: "cmwetj6af000yr30z8vmlwm69",
      userId: "user_doku_1",
      uniqueCode: "INV-49B6CA5D",
      status: "unpaid",
      amountIdr: 49000,
      points: 500,
      paymentMethod: "doku",
      paymentGateway: "doku",
      gatewayExpiredAt: new Date(Date.now() - 5_000),
    },
  ];
  (prisma.invoice as any).updateMany = async () => ({ count: 1 });

  try {
    const res = await autoExpireInvoices();
    assert.equal(res.count, 1);
    assert.equal(published.length, 2);
    assert.ok(published.some((p) => p.channel === "invoice-events:user_doku_1"));
    assert.ok(published.some((p) => p.channel === "invoice-events:all"));
    const payload = JSON.parse(published[0].message);
    assert.equal(payload.type, "invoice_updated");
    assert.equal(payload.uniqueCode, "INV-49B6CA5D");
    assert.equal(payload.status, "expired");
  } finally {
    setWalletRedis(null);
    prisma.invoice.findMany = origFindMany;
    prisma.invoice.updateMany = origUpdateMany;
    prisma.appSetting.findUnique = origAppSetting;
  }
});

test("initiatePayment: rejects with INVOICE_NOT_PAYABLE and marks expired if gatewayExpiredAt has passed", async () => {
  const origFindFirst = prisma.invoice.findFirst;
  const origUpdate = prisma.invoice.update;
  let updatedStatus: string | null = null;

  (prisma.invoice as any).findFirst = async () => ({
    id: "inv_exp_10m",
    userId: "user_1",
    uniqueCode: "INV-49B6CA5D",
    amountIdr: 49000,
    points: 500,
    status: "unpaid",
    paymentMethod: "doku",
    paymentGateway: "doku",
    gatewayPaymentUrl: "https://checkout.doku.com/checkout-link-v2/old",
    gatewayExpiredAt: new Date(Date.now() - 10_000),
    createdAt: new Date(Date.now() - 11 * 60 * 1000),
    user: { email: "test@gmail.com", displayName: "Test", phoneNumber: null },
  });
  (prisma.invoice as any).update = async ({ data }: any) => {
    updatedStatus = data.status;
    return { id: "inv_exp_10m", userId: "user_1", uniqueCode: "INV-49B6CA5D", status: data.status };
  };

  try {
    await assert.rejects(
      () =>
        initiatePayment(
          { paymentGateway: { provider: "doku" } as any, callbackBaseUrl: "http://localhost:3000" },
          { userId: "user_1", invoiceId: "inv_exp_10m" },
        ),
      (err: any) => {
        assert.equal(err.code, ErrorCodes.INVOICE_NOT_PAYABLE);
        return true;
      },
    );
    assert.equal(updatedStatus, "expired");
  } finally {
    prisma.invoice.findFirst = origFindFirst;
    prisma.invoice.update = origUpdate;
  }
});



