import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveDkimConfig,
  renderEmailLayout,
  createSmtpMailer,
  sanitizeHeaderToken,
  extractEnvelopeAddress,
  escapeHtml,
} from "./smtp.js";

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

test("smtp: sanitizeHeaderToken strips control characters, angle brackets, and quotes", () => {
  assert.equal(sanitizeHeaderToken('user\r\n<test>"foo"\\bar'), "usertestfoobar");
  assert.equal(sanitizeHeaderToken("  normal@user.com  "), "normal@user.com");
});

test("smtp: extractEnvelopeAddress parses RFC envelope correctly", () => {
  assert.equal(extractEnvelopeAddress('"SatuLabs Support" <noreply@satulabs.id>'), "noreply@satulabs.id");
  assert.equal(extractEnvelopeAddress("noreply@satulabs.id"), "noreply@satulabs.id");
  assert.equal(extractEnvelopeAddress("invalid-address"), "noreply@satulabs.id");
});

test("smtp: escapeHtml escapes harmful characters for HTML emails", () => {
  const dirty = `<script>alert("XSS & danger")</script> 'test'`;
  const clean = escapeHtml(dirty);
  assert.equal(clean, "&lt;script&gt;alert(&quot;XSS &amp; danger&quot;)&lt;/script&gt; &#39;test&#39;");
});

test("smtp: sendSupportEmail uses sanitized headers, standardized subject, and escaped HTML", async () => {
  let sentOptions: any = null;
  const mockTransporter: any = {
    async sendMail(opts: any) {
      sentOptions = opts;
      return { messageId: "mock-id" };
    },
  };

  const mailer = createSmtpMailer(mockTransporter);
  await mailer.sendSupportEmail!({
    userId: "usr_12345",
    userEmail: "customer@gmail.com",
    displayName: "Budi Santoso",
    category: "invoice",
    message: "Halo tim,\nInvoice INV-12345678 sudah dibayar.\n<script>alert('xss')</script>",
  });

  assert.ok(sentOptions);
  assert.equal(sentOptions.to, "support@satulabs.id");
  assert.equal(sentOptions.replyTo, "customer@gmail.com");
  assert.equal(sentOptions.from, '"customer@gmail.com via SatuLabs" <noreply@satulabs.id>');
  assert.equal(sentOptions.subject, "[Bantuan: Pembayaran & Invoice] - customer@gmail.com");
  assert.ok(sentOptions.messageId.startsWith("<auth-support-"));
  assert.ok(sentOptions.messageId.endsWith("@satulabs.id>"));

  // Check HTML escaping and line breaks
  assert.ok(sentOptions.html.includes("&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;"));
  assert.ok(!sentOptions.html.includes("<script>"));
  assert.ok(sentOptions.html.includes("Invoice INV-12345678 sudah dibayar.<br>"));
  assert.ok(sentOptions.html.includes("Pembayaran &amp; Invoice") || sentOptions.html.includes("Pembayaran & Invoice"));
  assert.ok(sentOptions.html.includes("usr_12345"));
  assert.ok(sentOptions.html.includes("Budi Santoso"));

  // Check text alternative
  assert.ok(sentOptions.text.includes("[Bantuan: Pembayaran & Invoice] - customer@gmail.com"));
  assert.ok(sentOptions.text.includes("Email: customer@gmail.com"));
  assert.ok(sentOptions.text.includes("Invoice INV-12345678 sudah dibayar."));
});

test("smtp: sendSupportEmail handles all 5 categories with standardized subjects", async () => {
  const categories = [
    { cat: "invoice" as const, label: "Pembayaran & Invoice" },
    { cat: "billing" as const, label: "Tagihan & Billing" },
    { cat: "generate" as const, label: "Render & Pemotongan Saldo" },
    { cat: "account" as const, label: "Akun & Keamanan" },
    { cat: "other" as const, label: "Lainnya" },
  ];

  for (const { cat, label } of categories) {
    let sentOptions: any = null;
    const mockTransporter: any = {
      async sendMail(opts: any) {
        sentOptions = opts;
        return { messageId: "mock-id" };
      },
    };
    const mailer = createSmtpMailer(mockTransporter);
    await mailer.sendSupportRequest!({
      userId: "usr_cat",
      userEmail: "test@yahoo.com",
      category: cat,
      message: `Keluhan kategori ${cat}`,
    });
    assert.equal(sentOptions.subject, `[Bantuan: ${label}] - test@yahoo.com`);
  }
});

// Run Customer Support route and service integration suite
import "../auth/support.test.js";

