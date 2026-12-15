import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import {
  AuthResponses,
  ErrorCodes,
  RateLimitConfig,
  SUPPORT_CATEGORIES,
  hashSecret,
  type SendSupportEmailParams,
} from "@ai-gen-free/core";
import { registerAuthRoutes } from "../routes/auth.js";
import { submitSupportRequest } from "./service.js";
import { setCacheRedis } from "../lib/cache.js";

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 16) {
  process.env.SESSION_SECRET = "test_session_secret_min_16_characters";
}

class MockRedis {
  public store = new Map<string, { value: number; expireAt: number }>();
  public kv = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.kv.get(key) ?? null;
  }

  async set(key: string, val: string, _mode?: string, _ttl?: number): Promise<string> {
    this.kv.set(key, val);
    return "OK";
  }

  async incr(key: string): Promise<number> {
    const entry = this.store.get(key);
    const now = Date.now();
    if (entry && entry.expireAt > now) {
      entry.value += 1;
      return entry.value;
    }
    this.store.set(key, { value: 1, expireAt: now + 3600 * 1000 });
    return 1;
  }

  async expire(key: string, seconds: number): Promise<number> {
    const entry = this.store.get(key);
    if (entry) {
      entry.expireAt = Date.now() + seconds * 1000;
      return 1;
    }
    return 0;
  }

  async ttl(key: string): Promise<number> {
    const entry = this.store.get(key);
    if (!entry) return -2;
    const remaining = Math.max(0, Math.ceil((entry.expireAt - Date.now()) / 1000));
    return remaining;
  }
}

function createMockSession(token: string, userId = "usr_budi_123", email = "budi@gmail.com", banned = false) {
  const tokenHash = hashSecret(process.env.SESSION_SECRET!, token);
  return {
    tokenHash,
    data: {
      id: "sess_" + token,
      userId,
      tokenHash,
      kind: "user",
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      createdAt: new Date().toISOString(),
      ip: "127.0.0.1",
      userAgent: "TestAgent/1.0",
      deviceId: "dev_1",
      user: {
        id: userId,
        email,
        displayName: "Budi Santoso",
        role: "user",
        bannedAt: banned ? new Date().toISOString() : null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    },
  };
}

test("Customer Support: RateLimitConfig and AuthResponses definitions", () => {
  // Rate limit rule
  assert.equal(RateLimitConfig.supportRequest.maxAttempts, 5);
  assert.equal(RateLimitConfig.supportRequest.windowSeconds, 1800);
  assert.equal(RateLimitConfig.supportRequest.lockoutSeconds, 1800);
  assert.equal(RateLimitConfig.CUSTOMER_SUPPORT_REQUEST.maxAttempts, 5);

  // Error and success response
  assert.equal(AuthResponses.errors.SUPPORT_INVALID_PAYLOAD.code, "E002");
  assert.equal(AuthResponses.errors.SUPPORT_INVALID_PAYLOAD.status, 400);
  assert.equal(AuthResponses.success.SUPPORT_REQUEST_SENT.status, 200);

  // 5 Canonical categories
  assert.deepEqual(SUPPORT_CATEGORIES, ["invoice", "billing", "generate", "account", "other"]);
});

test("submitSupportRequest unit: enforces rate limit, calls mailer, records non-blocking activity", async () => {
  const redis = new MockRedis();
  const sentEmails: SendSupportEmailParams[] = [];
  const mockMailer: any = {
    async sendSupportEmail(params: SendSupportEmailParams) {
      sentEmails.push(params);
    },
  };

  const userId = "usr_unit_test";
  const user = { id: userId, email: "tester@gmail.com", displayName: "Tester Name" };

  // First 5 attempts succeed
  for (let i = 1; i <= 5; i++) {
    const res = await submitSupportRequest(userId, {
      category: "billing",
      message: `Pesan bantuan ke-${i} yang cukup panjang untuk validasi.`,
      redis: redis as any,
      mailer: mockMailer,
      user,
    });
    assert.equal(res.message, AuthResponses.success.SUPPORT_REQUEST_SENT.message);
  }

  assert.equal(sentEmails.length, 5);

  // 6th attempt must be rejected with 429
  await assert.rejects(
    async () => {
      await submitSupportRequest(userId, {
        category: "billing",
        message: "Pesan bantuan ke-6 yang harus ditolak rate limit.",
        redis: redis as any,
        mailer: mockMailer,
        user,
      });
    },
    (err: any) => {
      assert.equal(err.status, 429);
      assert.equal(err.code, "A008");
      return true;
    },
  );

  assert.equal(sentEmails.length, 5); // Did not increase
});

test("submitSupportRequest unit: maps SMTP failure to 503 A005", async () => {
  const redis = new MockRedis();
  const mockFailingMailer: any = {
    async sendSupportEmail() {
      throw new Error("SMTP connection timeout");
    },
  };

  await assert.rejects(
    async () => {
      await submitSupportRequest("usr_fail_smtp", {
        category: "account",
        message: "Pesan bantuan valid minimal 10 karakter.",
        redis: redis as any,
        mailer: mockFailingMailer,
        user: { id: "usr_fail_smtp", email: "fail@gmail.com", displayName: "Fail User" },
      });
    },
    (err: any) => {
      assert.equal(err.status, 503);
      assert.equal(err.code, "A005");
      return true;
    },
  );
});

test("POST /customer/support: rejects unauthenticated requests with 401 A006", async () => {
  const app = Fastify();
  await app.register(cookie);

  const redis = new MockRedis();
  setCacheRedis(redis as any);
  await registerAuthRoutes(app, { redis: redis as any, mailer: {} as any });

  // 1. Without any cookie or token
  const resNoSession = await app.inject({
    method: "POST",
    url: "/customer/support",
    payload: { category: "invoice", message: "Invoice INV-12345678 sudah dibayar" },
  });

  assert.equal(resNoSession.statusCode, 401);
  const jsonNoSession = resNoSession.json();
  assert.equal(jsonNoSession.error.code, "A006");

  // 2. With invalid session token
  const resInvalidSession = await app.inject({
    method: "POST",
    url: "/customer/support",
    headers: { cookie: "sid=non_existent_token" },
    payload: { category: "invoice", message: "Invoice INV-12345678 sudah dibayar" },
  });

  assert.equal(resInvalidSession.statusCode, 401);
  const jsonInvalid = resInvalidSession.json();
  assert.equal(jsonInvalid.error.code, "A006");

  // 3. With banned user
  const bannedSession = createMockSession("banned_token_123", "usr_banned", "banned@gmail.com", true);
  await redis.set(`cache:session:${bannedSession.tokenHash}`, JSON.stringify(bannedSession.data));

  const resBanned = await app.inject({
    method: "POST",
    url: "/customer/support",
    headers: { cookie: "sid=banned_token_123" },
    payload: { category: "invoice", message: "Invoice INV-12345678 sudah dibayar" },
  });

  assert.equal(resBanned.statusCode, 401);
  const jsonBanned = resBanned.json();
  assert.equal(jsonBanned.error.code, "A006");
});

test("POST /customer/support: validates payload (400 E002) without consuming rate limit quota", async () => {
  const app = Fastify();
  await app.register(cookie);

  const redis = new MockRedis();
  setCacheRedis(redis as any);
  const token = "valid_user_test_token_val";
  const session = createMockSession(token, "usr_val_test", "val@gmail.com");
  await redis.set(`cache:session:${session.tokenHash}`, JSON.stringify(session.data));

  const sentEmails: any[] = [];
  const mockMailer: any = {
    async sendSupportEmail(params: any) {
      sentEmails.push(params);
    },
  };

  await registerAuthRoutes(app, { redis: redis as any, mailer: mockMailer });

  const invalidPayloads = [
    { name: "invalid category", body: { category: "unknown_category", message: "Pesan valid sepuluh karakter" } },
    { name: "message too short", body: { category: "invoice", message: "pendek" } },
    { name: "message empty after trim", body: { category: "invoice", message: "          " } },
    { name: "message too long", body: { category: "invoice", message: "a".repeat(2001) } },
    { name: "empty body", body: {} },
  ];

  for (const tc of invalidPayloads) {
    const res = await app.inject({
      method: "POST",
      url: "/customer/support",
      headers: { cookie: `sid=${token}`, "user-agent": "TestAgent/1.0" },
      payload: tc.body,
    });

    assert.equal(res.statusCode, 400, `Failed on ${tc.name}`);
    const json = res.json();
    assert.equal(json.error.code, "E002");
  }

  // ADR 0016: Query string with empty body must be rejected as 400 E002
  const resQuery = await app.inject({
    method: "POST",
    url: "/customer/support?category=invoice&message=pesan%20valid%20minimal%20sepuluh",
    headers: { cookie: `sid=${token}`, "user-agent": "TestAgent/1.0" },
    payload: {},
  });
  assert.equal(resQuery.statusCode, 400);
  assert.equal(resQuery.json().error.code, "E002");

  // Verify rate limiter counter has not been incremented
  const attempts = redis.store.get("ratelimit:support:user:usr_val_test");
  assert.equal(attempts, undefined);
  assert.equal(sentEmails.length, 0);
});

test("POST /customer/support: anti-IDOR & anti-spoofing ignores client identity claims", async () => {
  const app = Fastify();
  await app.register(cookie);

  const redis = new MockRedis();
  setCacheRedis(redis as any);
  const token = "user_a_token_secret";
  const session = createMockSession(token, "usr_real_alice", "alice@gmail.com");
  await redis.set(`cache:session:${session.tokenHash}`, JSON.stringify(session.data));

  let capturedParams: SendSupportEmailParams | null = null;
  const mockMailer: any = {
    async sendSupportEmail(params: SendSupportEmailParams) {
      capturedParams = params;
    },
  };

  await registerAuthRoutes(app, { redis: redis as any, mailer: mockMailer });

  // Attacker attempts to spoof identity
  const res = await app.inject({
    method: "POST",
    url: "/customer/support",
    headers: { cookie: `sid=${token}`, "user-agent": "TestAgent/1.0" },
    payload: {
      category: "account",
      message: "Tolong periksa pengaturan keamanan akun saya.",
      email: "victim@gmail.com",
      userId: "usr_victim_id",
      displayName: "Fake Admin",
      amount: 999999,
      points: 5000,
    },
  });

  assert.equal(res.statusCode, 200);
  const json = res.json();
  assert.equal(json.ok, true);
  assert.ok(json.transaction_id);

  assert.ok(capturedParams);
  // Identitas WAJIB dari sesi server (alice), BUKAN klaim body (victim)!
  assert.equal((capturedParams as any).userEmail, "alice@gmail.com");
  assert.equal((capturedParams as any).userId, "usr_real_alice");
  assert.equal((capturedParams as any).category, "account");
});

test("POST /customer/support: happy path and rate limiting (5x per 30m)", async () => {
  const app = Fastify();
  await app.register(cookie);

  const redis = new MockRedis();
  setCacheRedis(redis as any);
  const token = "user_quota_token";
  const session = createMockSession(token, "usr_quota_123", "quota@gmail.com");
  await redis.set(`cache:session:${session.tokenHash}`, JSON.stringify(session.data));

  const sentEmails: SendSupportEmailParams[] = [];
  const mockMailer: any = {
    async sendSupportEmail(params: SendSupportEmailParams) {
      sentEmails.push(params);
    },
  };

  await registerAuthRoutes(app, { redis: redis as any, mailer: mockMailer });

  // Submissions 1 to 5: must return 200 OK
  for (let i = 1; i <= 5; i++) {
    const res = await app.inject({
      method: "POST",
      url: "/customer/support",
      headers: { cookie: `sid=${token}`, "user-agent": "TestAgent/1.0" },
      payload: {
        category: "generate",
        message: `Pengaduan render job cmu_12345678 ke-${i} proses render gagal.`,
      },
    });

    assert.equal(res.statusCode, 200);
    const json = res.json();
    assert.equal(json.ok, true);
    assert.equal(json.data.success, true);
    assert.ok(json.transaction_id);
    assert.equal(json.meta.transaction_id, json.transaction_id);
  }

  assert.equal(sentEmails.length, 5);

  // 6th submission: must be rejected with 429 A008
  const resLimit = await app.inject({
    method: "POST",
    url: "/customer/support",
    headers: { cookie: `sid=${token}`, "user-agent": "TestAgent/1.0" },
    payload: {
      category: "generate",
      message: "Pengaduan render ke-6 yang harus ditolak.",
    },
  });

  assert.equal(resLimit.statusCode, 429);
  const jsonLimit = resLimit.json();
  assert.equal(jsonLimit.error.code, "A008");
  assert.equal(sentEmails.length, 5); // SMTP not invoked on 6th
});
