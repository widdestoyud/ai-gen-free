import { prisma, LegalBroadcastStatus } from "@ai-gen-free/db";
import type { LegalMailer } from "./legal-mailer.js";

export interface LegalBroadcastJobData {
  broadcastJobId: string;
  legalSlug: string;
  version: number;
  changeSummary: string;
  title: string;
}

export async function processLegalBroadcastJob(opts: {
  data: LegalBroadcastJobData;
  mailer: LegalMailer;
}) {
  const { broadcastJobId, legalSlug, title, changeSummary } = opts.data;

  const broadcastRecord = await prisma.legalBroadcastJob.findUnique({
    where: { id: broadcastJobId },
  });

  if (!broadcastRecord) {
    console.warn(`[legal-notify] Job record ${broadcastJobId} not found, skipping.`);
    return;
  }

  if (broadcastRecord.status === LegalBroadcastStatus.completed) {
    console.info(`[legal-notify] Job ${broadcastJobId} already completed.`);
    return;
  }

  try {
    const totalRecipients =
      broadcastRecord.totalRecipients > 0
        ? broadcastRecord.totalRecipients
        : await prisma.user.count({
            where: {
              role: "user",
              emailVerifiedAt: { not: null },
              bannedAt: null,
            },
          });

    await prisma.legalBroadcastJob.update({
      where: { id: broadcastJobId },
      data: {
        status: LegalBroadcastStatus.running,
        totalRecipients,
        startedAt: broadcastRecord.startedAt ?? new Date(),
      },
    });

    let cursorId = broadcastRecord.lastCursorUserId;
    let sentCount = broadcastRecord.sentCount;
    let failedCount = broadcastRecord.failedCount;

    while (true) {
      const recipients = await prisma.user.findMany({
        where: {
          role: "user",
          emailVerifiedAt: { not: null },
          bannedAt: null,
          ...(cursorId ? { id: { gt: cursorId } } : {}),
        },
        orderBy: { id: "asc" },
        take: 50,
        select: { id: true, email: true, displayName: true },
      });

      if (recipients.length === 0) {
        break;
      }

      for (const recipient of recipients) {
        try {
          await opts.mailer.sendLegalUpdateEmail(
            recipient.email,
            recipient.displayName,
            title,
            changeSummary,
            legalSlug,
          );
          sentCount++;
        } catch (mailErr) {
          console.error(
            `[legal-notify] Error sending email to ${recipient.email}:`,
            mailErr,
          );
          failedCount++;
        }
        cursorId = recipient.id;
      }

      await prisma.legalBroadcastJob.update({
        where: { id: broadcastJobId },
        data: {
          sentCount,
          failedCount,
          lastCursorUserId: cursorId,
        },
      });

      if (recipients.length === 50) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    }

    await prisma.legalBroadcastJob.update({
      where: { id: broadcastJobId },
      data: {
        status: LegalBroadcastStatus.completed,
        finishedAt: new Date(),
        sentCount,
        failedCount,
      },
    });

    console.info(
      `[legal-notify] Finished broadcast job ${broadcastJobId}. Sent: ${sentCount}, Failed: ${failedCount}`,
    );
  } catch (err: any) {
    console.error(`[legal-notify] Broadcast job ${broadcastJobId} failed:`, err);
    await prisma.legalBroadcastJob.update({
      where: { id: broadcastJobId },
      data: {
        status: LegalBroadcastStatus.failed,
        errorMessage: err instanceof Error ? err.message : String(err),
        finishedAt: new Date(),
      },
    });
    throw err;
  }
}
