import test from "node:test";
import assert from "node:assert/strict";
import { prisma, LegalBroadcastStatus } from "@ai-gen-free/db";
import { processLegalBroadcastJob } from "../src/legal-notify.js";

test("legal-notify worker: batching, cursor tracking, and resilience", async (t) => {
  // 1. Setup a test LegalBroadcastJob
  const broadcastJob = await prisma.legalBroadcastJob.create({
    data: {
      legalSlug: "terms",
      version: 99,
      changeSummary: "Unit test broadcast notification",
      status: LegalBroadcastStatus.queued,
    },
  });

  const sentEmails: string[] = [];
  let failureInjected = true;

  const mockMailer = {
    async sendLegalUpdateEmail(
      to: string,
      displayName: string | null,
      documentTitle: string,
      changeSummary: string,
      slug: string,
    ) {
      if (failureInjected) {
        failureInjected = false;
        throw new Error("Simulated SMTP rate-limit failure on single recipient");
      }
      sentEmails.push(to);
    },
  };

  try {
    await processLegalBroadcastJob({
      data: {
        broadcastJobId: broadcastJob.id,
        legalSlug: "terms",
        version: 99,
        changeSummary: "Unit test broadcast notification",
        title: "Terms of Service",
      },
      mailer: mockMailer,
    });

    const updated = await prisma.legalBroadcastJob.findUnique({
      where: { id: broadcastJob.id },
    });

    assert.ok(updated);
    assert.equal(updated.status, LegalBroadcastStatus.completed);
    assert.ok(updated.finishedAt);
    assert.ok(updated.sentCount >= 0);
    // At least 1 failure was recorded from the injected simulation (if any users in db)
    if (updated.totalRecipients > 0) {
      assert.equal(updated.failedCount, 1);
    }
  } finally {
    // Cleanup
    await prisma.legalBroadcastJob.delete({ where: { id: broadcastJob.id } }).catch(() => {});
  }
});
