import test from "node:test";
import assert from "node:assert/strict";
import { createLegalMailer, resolveDkimConfig } from "../src/legal-mailer.js";

test("resolveDkimConfig: handles missing vs present dkim env vars with newline normalization", () => {
  const origDomain = process.env.DKIM_DOMAIN_NAME;
  const origKey = process.env.DKIM_PRIVATE_KEY;
  try {
    delete process.env.DKIM_DOMAIN_NAME;
    delete process.env.DKIM_PRIVATE_KEY;
    assert.equal(resolveDkimConfig(), undefined);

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
    if (origKey) process.env.DKIM_PRIVATE_KEY = origKey; else delete process.env.DKIM_PRIVATE_KEY;
  }
});

test("legal-mailer: sends multipart/alternative with text fallback, RFC 8058 headers, and RFC 5322 messageId", async () => {
  let sentOptions: any = null;
  const mockTransporter: any = {
    async sendMail(opts: any) {
      sentOptions = opts;
      return { messageId: "mock-legal-id" };
    },
  };

  const mailer = createLegalMailer(mockTransporter);
  await mailer.sendLegalUpdateEmail(
    "user@gmail.com",
    "John Doe",
    "Ketentuan Layanan",
    "Pembaruan batasan konten AI",
    "terms",
  );

  assert.ok(sentOptions);
  assert.equal(sentOptions.to, "user@gmail.com");
  assert.ok(sentOptions.subject.includes("Pembaruan: Ketentuan Layanan - SatuLabs"));
  assert.equal(sentOptions.replyTo, "support@satulabs.id");
  assert.ok(sentOptions.messageId.endsWith("@satulabs.id>"));
  assert.ok(sentOptions.messageId.startsWith("<legal-terms-"));

  // Plain text fallback verification
  assert.ok(typeof sentOptions.text === "string" && sentOptions.text.length > 0);
  assert.ok(sentOptions.text.includes("Pembaruan: Ketentuan Layanan"));
  assert.ok(sentOptions.text.includes("Pembaruan batasan konten AI"));
  assert.ok(sentOptions.text.includes("https://satulabs.id/terms"));

  // RFC 8058 Unsubscribe headers verification
  assert.ok(sentOptions.headers);
  assert.equal(sentOptions.headers["List-Unsubscribe"], "<https://satulabs.id/terms>");
  assert.equal(sentOptions.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.equal(sentOptions.headers["Precedence"], "bulk");
});
