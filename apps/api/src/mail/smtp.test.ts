import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveDkimConfig,
  renderEmailLayout,
  createSmtpMailer,
  sanitizeHeaderToken,
  extractEnvelopeAddress,
  escapeHtml,
  smtpSecure,
  formatSupportSenderDisplayName,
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

test("smtp: email layout does not contain spam triggers in preheader (opacity, tiny font, low contrast)", () => {
  const html = renderEmailLayout({
    title: "Test Title",
    preheader: "Kode verifikasi: 123456",
    contentHtml: "<p>Konten</p>",
  });
  assert.ok(!html.includes("opacity: 0"));
  assert.ok(!html.includes("opacity:0"));
  assert.ok(!html.includes("font-size: 1px"));
  assert.ok(!html.includes("line-height: 1px"));
  assert.ok(!html.includes("color: #0d0f14"));
  assert.ok(html.includes("display: none; max-height: 0px; overflow: hidden; mso-hide: all;"));
});

test("smtp: smtpSecure deterministically resolves TLS mode from env", () => {
  const origSecure = process.env.SMTP_SECURE;
  const origPort = process.env.SMTP_PORT;
  try {
    // Explicit SMTP_SECURE=true / 1
    process.env.SMTP_SECURE = "true";
    assert.equal(smtpSecure(), true);
    process.env.SMTP_SECURE = "1";
    assert.equal(smtpSecure(), true);

    // Explicit SMTP_SECURE=false / 0
    process.env.SMTP_SECURE = "false";
    assert.equal(smtpSecure(), false);
    process.env.SMTP_SECURE = "0";
    assert.equal(smtpSecure(), false);

    // Unset SMTP_SECURE, falls back to port inspection
    delete process.env.SMTP_SECURE;

    process.env.SMTP_PORT = "465";
    assert.equal(smtpSecure(), true);

    process.env.SMTP_PORT = "1025";
    assert.equal(smtpSecure(), false);

    process.env.SMTP_PORT = "587";
    assert.equal(smtpSecure(), false);
  } finally {
    if (origSecure !== undefined) process.env.SMTP_SECURE = origSecure;
    else delete process.env.SMTP_SECURE;
    if (origPort !== undefined) process.env.SMTP_PORT = origPort;
    else delete process.env.SMTP_PORT;
  }
});

test("smtp: formatSupportSenderDisplayName sanitizes display name and eliminates @ from display name", () => {
  // 1. User with valid display name
  assert.equal(
    formatSupportSenderDisplayName("Ahmad Dahlan", "ahmad@gmail.com"),
    "Ahmad Dahlan via SatuLabs",
  );

  // 2. User without display name (undefined / null / empty / "-") falls back to email username prefix
  assert.equal(
    formatSupportSenderDisplayName(undefined, "budi.santoso@yahoo.com"),
    "budi.santoso via SatuLabs",
  );
  assert.equal(
    formatSupportSenderDisplayName(null, "kluenueu@ymail.com"),
    "kluenueu via SatuLabs",
  );
  assert.equal(
    formatSupportSenderDisplayName("-", "kluenueu@ymail.com"),
    "kluenueu via SatuLabs",
  );
  assert.equal(
    formatSupportSenderDisplayName("", "user123@gmail.com"),
    "user123 via SatuLabs",
  );

  // 3. User entered email as display name: @ must be stripped
  assert.equal(
    formatSupportSenderDisplayName("user@domain.com", "user@domain.com"),
    "userdomain.com via SatuLabs",
  );

  // 4. Header injection attempt: CRLF, quotes, and @ must be stripped
  assert.equal(
    formatSupportSenderDisplayName("Budi\r\nBCC: victim@target.com", "budi@gmail.com"),
    "BudiBCC: victimtarget.com via SatuLabs",
  );

  // 5. Extreme fallback: empty / null inputs
  assert.equal(
    formatSupportSenderDisplayName(null, ""),
    "Pelanggan SatuLabs",
  );
  assert.equal(
    formatSupportSenderDisplayName("", undefined),
    "Pelanggan SatuLabs",
  );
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
  assert.equal(sentOptions.from, '"Budi Santoso via SatuLabs" <noreply@satulabs.id>');
  assert.ok(!sentOptions.from.includes("@gmail.com via SatuLabs"));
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

test("smtp: sendSupportEmail falls back to email prefix when displayName is empty or hyphen", async () => {
  let sentOptions: any = null;
  const mockTransporter: any = {
    async sendMail(opts: any) {
      sentOptions = opts;
      return { messageId: "mock-id" };
    },
  };

  const mailer = createSmtpMailer(mockTransporter);
  await mailer.sendSupportEmail!({
    userId: "usr_67890",
    userEmail: "kluenueu@ymail.com",
    displayName: "-",
    category: "generate",
    message: "Keluhan render",
  });

  assert.ok(sentOptions);
  assert.equal(sentOptions.from, '"kluenueu via SatuLabs" <noreply@satulabs.id>');
  assert.ok(!sentOptions.from.includes("@ymail.com via SatuLabs"));
  assert.equal(sentOptions.replyTo, "kluenueu@ymail.com");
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

