import { JobErrorCodes, type ProviderStatus } from "@ai-gen-free/core";

const QUEUED = new Set(["NOT_START", "SUBMITTED", "QUEUED"]);

export function mapSirayStatus(status: string | undefined): ProviderStatus["state"] | null {
  const value = (status ?? "").toUpperCase();
  if (QUEUED.has(value)) return "queued";
  if (value === "IN_PROGRESS") return "running";
  if (value === "SUCCESS") return "succeeded";
  if (value === "FAILURE") return "failed";
  return null;
}

export function parseSirayProgress(progress: unknown): number | undefined {
  if (typeof progress === "number" && Number.isFinite(progress)) {
    return clampPct(progress);
  }
  if (typeof progress !== "string") return undefined;
  const match = progress.match(/(\d+(?:\.\d+)?)/);
  if (!match) return undefined;
  return clampPct(Number(match[1]));
}

export function isPolicyFailCode(failCode?: string, failReason?: string): boolean {
  if (failCode) {
    const compact = failCode.replace(/[^a-zA-Z]/g, "").toLowerCase();
    if (
      compact === "contentpolicyviolation" ||
      compact.endsWith("sensitivecontentdetected")
    ) {
      return true;
    }
  }
  if (failReason) {
    const reason = failReason.toLowerCase();
    if (
      reason.includes("moderation_blocked") ||
      reason.includes("rejected by moderation") ||
      reason.includes("content_policy_violation") ||
      reason.includes("safety_violations") ||
      reason.includes("sensitive_content") ||
      reason.includes("content filter")
    ) {
      return true;
    }
  }
  return false;
}

export function classifySirayFailure(failCode?: string, failReason?: string): string {
  if (isPolicyFailCode(failCode, failReason)) return JobErrorCodes.PROVIDER_POLICY;
  return JobErrorCodes.PROVIDER_ERROR;
}

export function classifySirayHttpStatus(httpStatus: number, failCode?: string, failReason?: string): {
  retryable: boolean;
  errorCode: string;
} {
  if (httpStatus === 401 || httpStatus === 403) {
    return { retryable: false, errorCode: JobErrorCodes.PROVIDER_NOT_CONFIGURED };
  }
  if (httpStatus === 429 || httpStatus >= 500) {
    return { retryable: true, errorCode: JobErrorCodes.PROVIDER_UNAVAILABLE };
  }
  if (httpStatus >= 400 && httpStatus < 500) {
    return {
      retryable: false,
      errorCode: isPolicyFailCode(failCode, failReason) ? JobErrorCodes.PROVIDER_POLICY : JobErrorCodes.PROVIDER_ERROR,
    };
  }
  return { retryable: true, errorCode: JobErrorCodes.PROVIDER_UNAVAILABLE };
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}
