import test from "node:test";
import assert from "node:assert/strict";
import { resolveDkimConfig } from "./smtp.js";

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
