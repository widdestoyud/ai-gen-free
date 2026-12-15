export type LegalSlug = "terms" | "privacy" | "upload-policy";

export interface LegalDocumentDto {
  slug: LegalSlug;
  title: string;
  contentId: string;
  contentEn: string;
  version: number;
  publishedAt: string;
  changeSummary: string | null;
}

export interface AdminLegalBroadcastJob {
  id: string;
  legalSlug: string;
  version: number;
  changeSummary: string;
  status: "queued" | "running" | "completed" | "failed";
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  lastCursorUserId: string | null;
  errorMessage: string | null;
  triggeredByAdminId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminLegalDocumentWithJobs extends LegalDocumentDto {
  broadcastJobs: AdminLegalBroadcastJob[];
  updatedAt: string;
}
