import test from "node:test";
import assert from "node:assert/strict";
import { resolveDkimConfig, renderEmailLayout, createSmtpMailer } from "./smtp.js";

test("resolveDkimConfig: returns undefined when DKIM env vars are not set", () => {
  const origDomain = process.env.DKIM_DOMAIN_NAME;
  const origKey = process.env.DKIM_PRIVATE_KEY;
  try {
    delete process.env.DKIM_DOMAIN_NAME;
    delete process.env.DKIM_PRIVATE_KEY;
    const config = resolveDkimConfig();
    assert.equal(config, undefined);
  } finally {
    if (origDomain) process.env.DKIM_DOMAIN_NAME = origDomain;
    if (origKey) process.env.DKIM_PRIVATE_KEY = origKey;
  }
});

test("resolveDkimConfig: returns valid DKIMOptions with normalized newlines when configured", () => {
  const origDomain = process.env.DKIM_DOMAIN_NAME;
  const origSelector = process.env.DKIM_KEY_SELECTOR;
  const origKey = process.env.DKIM_PRIVATE_KEY;
  try {
    process.env.DKIM_DOMAIN_NAME = "satulabs.id";
    process.env.DKIM_KEY_SELECTOR = "mail";
    process.env.DKIM_PRIVATE_KEY = "-----BEGIN RSA PRIVATE KEY-----\\nMIIEowIBAAKCAQEA\\n-----END RSA PRIVATE KEY-----";

    const config = resolveDkimConfig();
    assert.ok(config);
    assert.equal(config.domainName, "satulabs.id");
    assert.equal(config.keySelector, "mail");
    assert.ok(config.privateKey.includes("\n"));
    assert.ok(!config.privateKey.includes("\\n"));
  } finally {
    if (origDomain) process.env.DKIM_DOMAIN_NAME = origDomain; else delete process.env.DKIM_DOMAIN_NAME;
    if (origSelector) process.env.DKIM_KEY_SELECTOR = origSelector; else delete process.env.DKIM_KEY_SELECTOR;
    if (origKey) process.env.DKIM_PRIVATE_KEY = origKey; else delete process.env.DKIM_PRIVATE_KEY;
  }
});

test("smtp: email layout does not contain opacity:0 spam trigger in preheader", () => {
  const html = renderEmailLayout({
    title: "Test Title",
    preheader: "Kode verifikasi: 123456",
    contentHtml: "<p>Konten</p>",
  });
  assert.ok(!html.includes("opacity: 0"));
  assert.ok(!html.includes("opacity:0"));
  assert.ok(html.includes("display: none"));
  assert.ok(html.includes("font-size: 1px"));
});

test("smtp: sendOtp uses standardized Indonesian subject and RFC 5322 headers", async () => {
  let sentOptions: any = null;
  const mockTransporter: any = {
    async sendMail(opts: any) {
      sentOptions = opts;
      return { messageId: "mock-id" };
    },
  };

  const mailer = createSmtpMailer(mockTransporter);
  await mailer.sendOtp("user@gmail.com", "882910");

  assert.ok(sentOptions);
  assert.equal(sentOptions.to, "user@gmail.com");
  assert.equal(sentOptions.subject, "Kode Verifikasi Masuk - SatuLabs");
  assert.equal(sentOptions.replyTo, "support@satulabs.id");
  assert.ok(sentOptions.messageId.endsWith("@satulabs.id>"));
  assert.ok(sentOptions.messageId.startsWith("<auth-"));
  assert.ok(sentOptions.html.includes("Kode Verifikasi Masuk"));
  assert.ok(!sentOptions.html.includes("Login Verification Code"));
});

