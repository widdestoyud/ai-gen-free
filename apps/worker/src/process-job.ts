import {
  JobErrorCodes,
  RetryableProviderError,
  isRetryableProviderError,
  isTerminalProviderError,
  type Capability,
  type GenerationProvider,
  type ICircuitBreaker,
  type ObjectStorage,
  type ProviderHandle,
} from "@ai-gen-free/core";
import { captureJob, releaseJob } from "@ai-gen-free/wallet";
import { createHash } from "node:crypto";
import { extensionFor, fetchOutputBytes, type FetchedBytes } from "./fetch-output.js";
import { optimizeOutputImage } from "./optimize-output.js";
import { resolveInputImages } from "./resolve-inputs.js";
import { classifyJobFailure, formatFailureLog, formatFailureNote } from "./failure-source.js";
import { appendSirayJobNote, rememberSirayTaskId } from "./siray-file-log.js";
import { appendFalJobNote, rememberFalTaskId } from "./fal-file-log.js";

function rememberProviderTaskId(providerId: string, taskId: string): void {
  if (providerId === "falai" || providerId === "fal") {
    rememberFalTaskId(taskId);
  } else {
    rememberSirayTaskId(taskId);
  }
}

async function appendProviderJobNote(providerId: string, note: string): Promise<void> {
  if (providerId === "falai" || providerId === "fal") {
    await appendFalJobNote(note);
  } else {
    await appendSirayJobNote(note);
  }
}

const RETENTION_MS = 14 * 24 * 60 * 60 * 1000;
export const DEFAULT_IMAGE_TIMEOUT_MS = Number(process.env.IMAGE_JOB_TIMEOUT_MS ?? 300_000);
export const DEFAULT_VIDEO_TIMEOUT_MS = Number(process.env.VIDEO_JOB_TIMEOUT_MS ?? 300_000);
export const DEFAULT_UPSCALE_TIMEOUT_MS = Number(process.env.UPSCALE_JOB_TIMEOUT_MS ?? 300_000);
const POLL_INTERVAL_MS = 3_000;

export function resolveAdaptivePollIntervalMs(elapsedMs: number): number {
  if (elapsedMs < 30_000) return 3_000;
  if (elapsedMs < 90_000) return 6_000;
  return 12_000;
}

export function resolveJobTimeoutMs(mode: string, explicitTimeoutMs?: number, modelId?: string): number {
  if (typeof explicitTimeoutMs === "number" && explicitTimeoutMs > 0) {
    return explicitTimeoutMs;
  }
  if (modelId && modelId.toLowerCase().includes("upscale")) {
    return DEFAULT_UPSCALE_TIMEOUT_MS;
  }
  const isVideo = mode === "i2v" || mode === "t2v";
  return isVideo ? DEFAULT_VIDEO_TIMEOUT_MS : DEFAULT_IMAGE_TIMEOUT_MS;
}

export type GenerateJobRecord = {
  id: string;
  userId: string;
  status: string;
  cost: number;
  mode: string;
  modelId: string;
  providerId: string;
  providerJobId: string | null;
  prompt: string;
  params: Record<string, unknown>;
  startedAt: Date | null;
  nextGenerateAt: Date | null;
};

export type OutputAssetInput = {
  storageKey: string;
  contentType: string;
  bytes: number;
  sha256: string;
  expiresAt: Date;
};

export type GenerateJobStore = {
  get(jobId: string): Promise<GenerateJobRecord | null>;
  markRunning(jobId: string, startedAt: Date): Promise<void>;
  saveProviderJobId(jobId: string, providerJobId: string): Promise<void>;
  saveProviderOutputUrls(jobId: string, urls: string[]): Promise<void>;
  updateProgress(jobId: string, progressPct: number): Promise<void>;
  hasOutputAsset(jobId: string): Promise<boolean>;
  putOutputAsset(jobId: string, asset: OutputAssetInput): Promise<void>;
  succeed(jobId: string, opts: { userId: string; finishedAt: Date; nextGenerateAt: Date | null }): Promise<void>;
  fail(jobId: string, opts: { errorCode: string; finishedAt: Date }): Promise<void>;
  cooldownSeconds(): Promise<number>;
  listCopyPendingJobIds(olderThan: Date): Promise<string[]>;
};

export type WalletPort = {
  captureJob(opts: { userId: string; jobId: string; amount: number }): Promise<unknown>;
  releaseJob(opts: { userId: string; jobId: string; amount: number }): Promise<unknown>;
};

export type ProcessGenerateJobOpts = {
  jobId: string;
  providers: Map<string, GenerationProvider>;
  storage: ObjectStorage;
  store: GenerateJobStore;
  wallet?: WalletPort;
  redis?: { publish: (channel: string, message: string) => Promise<unknown> };
  circuitBreaker?: ICircuitBreaker;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  fetchBytes?: (url: string) => Promise<FetchedBytes>;
  optimizeImage?: (input: FetchedBytes, options?: { isUpscale?: boolean }) => Promise<FetchedBytes>;
  lastAttempt?: boolean;
  pollIntervalMs?: number;
  timeoutMs?: number;
  chaosPauseAfterSuccessMs?: number;
};

const TERMINAL = new Set(["succeeded", "failed", "canceled"]);

export async function processGenerateJob(opts: ProcessGenerateJobOpts): Promise<void> {
  const now = opts.now ?? (() => new Date());
  const sleep = opts.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const wallet = opts.wallet ?? { captureJob, releaseJob };
  const fetchBytes = opts.fetchBytes ?? ((url) => fetchOutputBytes(url));
  const optimizeImage = opts.optimizeImage ?? ((input, options) => optimizeOutputImage(input, options));
  const explicitPollIntervalMs = opts.pollIntervalMs;
  const chaosPauseAfterSuccessMs =
    opts.chaosPauseAfterSuccessMs ?? Number(process.env.CHAOS_PAUSE_AFTER_SUCCESS_MS ?? 0);

  const job = await opts.store.get(opts.jobId);
  if (!job || TERMINAL.has(job.status)) return;

  const timeoutMs = resolveJobTimeoutMs(job.mode, opts.timeoutMs, job.modelId);

  const provider = opts.providers.get(job.providerId);
  if (!provider) {
    await failJob(job, JobErrorCodes.PROVIDER_ERROR, opts, wallet, now, {
      sourceHint: "app",
      err: new Error(`adapter providerId=${job.providerId} tidak terdaftar di worker`),
    });
    return;
  }

  await opts.store.markRunning(job.id, now());
  const running = (await opts.store.get(job.id)) ?? job;
  const startedAt = running.startedAt ?? now();

  if (running.startedAt && now().getTime() - running.startedAt.getTime() > timeoutMs) {
    await failJob(running, JobErrorCodes.PROVIDER_TIMEOUT, opts, wallet, now, {
      sourceHint: "siray",
      err: new Error(`Generate job timed out after ${Math.round((now().getTime() - running.startedAt.getTime()) / 1000)}s`),
    });
    return;
  }

  let providerJobId = running.providerJobId;
  if (providerJobId) rememberProviderTaskId(running.providerId, providerJobId);
  const tempStorageKeys: string[] = [];
  const cleanupTempStorage = async () => {
    if (tempStorageKeys.length === 0) return;
    for (const key of tempStorageKeys) {
      try {
        await opts.storage.delete(key);
      } catch (err) {
        console.warn(`[cleanupTempStorage] Failed to delete temp key "${key}":`, err);
      }
    }
    tempStorageKeys.length = 0;
  };

  try {
    if (!providerJobId) {
      if (opts.circuitBreaker) {
        const check = await opts.circuitBreaker.canExecute();
        if (!check.allowed) {
          await failJob(running, JobErrorCodes.CIRCUIT_BREAKER_OPEN, opts, wallet, now, {
            sourceHint: "siray",
            err: new Error(check.reason ?? "Server GPU sedang mengalami antrian padat. Kredit Anda telah dikembalikan 100% otomatis."),
          });
          return;
        }
      }

      try {
        await opts.storage.put({
          key: "healthcheck/ping.txt",
          body: new Uint8Array([111, 107]),
          contentType: "text/plain",
        });
      } catch (err) {
        throw new RetryableProviderError(`storage not ready before ${running.providerId}: ${errorDetail(err)}`, { cause: err });
      }

      const resolvedInputs = await resolveInputImages({
        userId: running.userId,
        jobId: running.id,
        params: running.params,
        storage: opts.storage,
        fetchBytes,
      });
      if (resolvedInputs.tempStorageKeys && resolvedInputs.tempStorageKeys.length > 0) {
        tempStorageKeys.push(...resolvedInputs.tempStorageKeys);
      }

      const submitParams: Record<string, unknown> = {
        ...running.params,
        ...(resolvedInputs.image ? { image: resolvedInputs.image, image_url: resolvedInputs.image } : {}),
        ...(resolvedInputs.images ? { images: resolvedInputs.images } : {}),
        ...(resolvedInputs.mask ? { mask: resolvedInputs.mask, mask_url: resolvedInputs.mask } : {}),
      };

      const handle = await provider.submit({
        mode: running.mode as Capability,
        modelId: running.modelId,
        prompt: running.prompt,
        params: submitParams,
        inputFiles: [],
      });
      providerJobId = handle.providerJobId;
      rememberProviderTaskId(running.providerId, providerJobId);
      await opts.store.saveProviderJobId(job.id, providerJobId);
      console.log(JSON.stringify({ event: "job.provider_submitted", jobId: job.id, providerJobId }));
      await appendProviderJobNote(running.providerId, `RESULT=submitted ${running.providerId === "falai" ? "falTaskId" : "sirayTaskId"}=${providerJobId} jobId=${job.id}`);
    }

    const cachedUrls = cachedOutputUrls(running.params);
    if (cachedUrls.length > 0) {
      await cleanupTempStorage();
      await completeSuccess(running, cachedUrls, opts, wallet, now, fetchBytes, optimizeImage);
      return;
    }

    const handle: ProviderHandle = { providerId: provider.id, providerJobId };
    while (true) {
      const elapsedMs = now().getTime() - startedAt.getTime();
      if (elapsedMs > timeoutMs) {
        await cleanupTempStorage();
        await failJob(running, JobErrorCodes.PROVIDER_TIMEOUT, opts, wallet, now, { sourceHint: "siray" });
        return;
      }
      const status = await provider.getStatus(handle);
      if (typeof status.progress === "number") {
        await opts.store.updateProgress(job.id, status.progress);
        if (opts.redis) {
          try {
            await opts.redis.publish(
              `job-events:${job.id}`,
              JSON.stringify({
                jobId: job.id,
                status: "running",
                progressPct: status.progress,
              }),
            );
          } catch {}
        }
      }
      if (status.state === "failed") {
        await cleanupTempStorage();
        await failJob(running, status.errorCode ?? JobErrorCodes.PROVIDER_ERROR, opts, wallet, now, {
          sourceHint: "siray",
          err: new Error(status.errorCode ?? JobErrorCodes.PROVIDER_ERROR),
        });
        return;
      }
      if (status.state === "succeeded") {
        const urls = status.outputUrls ?? [];
        await appendProviderJobNote(
          running.providerId,
          `PROVIDER_SUCCESS jobId=${job.id} urls=${urls.length} chaosPauseMs=${Number.isFinite(chaosPauseAfterSuccessMs) ? chaosPauseAfterSuccessMs : 0}`,
        );
        await opts.store.saveProviderOutputUrls(job.id, urls);
        running.params = { ...running.params, providerOutputUrls: urls };
        if (Number.isFinite(chaosPauseAfterSuccessMs) && chaosPauseAfterSuccessMs > 0) {
          console.warn(
            JSON.stringify({
              event: "job.chaos_pause_after_success",
              jobId: job.id,
              ms: chaosPauseAfterSuccessMs,
            }),
          );
          await sleep(chaosPauseAfterSuccessMs);
        }
        await cleanupTempStorage();
        await completeSuccess(running, urls, opts, wallet, now, fetchBytes, optimizeImage);
        return;
      }
      const nextSleepMs = explicitPollIntervalMs ?? resolveAdaptivePollIntervalMs(elapsedMs);
      await sleep(nextSleepMs);
    }
  } catch (err) {
    await cleanupTempStorage();
    if (isTerminalProviderError(err)) {
      await failJob(running, err.errorCode, opts, wallet, now, { err });
      return;
    }
    if (isRetryableProviderError(err) || isNetworkLike(err)) {
      const isPastTimeout = running.startedAt && now().getTime() - running.startedAt.getTime() >= timeoutMs;
      if (opts.lastAttempt || isPastTimeout) {
        if (shouldDeferCopy(running, err)) {
          await deferCopy(running, err);
          return;
        }
        await failJob(
          running,
          isOutputCopyError(err)
            ? JobErrorCodes.OUTPUT_COPY_FAILED
            : isPastTimeout
              ? JobErrorCodes.PROVIDER_TIMEOUT
              : JobErrorCodes.PROVIDER_UNAVAILABLE,
          opts,
          wallet,
          now,
          { err },
        );
        return;
      }
      throw err;
    }
    await failJob(running, JobErrorCodes.PROVIDER_ERROR, opts, wallet, now, { err });
  }
}

async function completeSuccess(
  job: GenerateJobRecord,
  outputUrls: string[],
  opts: ProcessGenerateJobOpts,
  wallet: WalletPort,
  now: () => Date,
  fetchBytes: (url: string) => Promise<FetchedBytes>,
  optimizeImage: (input: FetchedBytes, options?: { isUpscale?: boolean }) => Promise<FetchedBytes>,
) {
  const already = await opts.store.hasOutputAsset(job.id);
  let outputContentType = job.mode === "i2v" || job.mode === "t2v" ? "video/mp4" : "image/webp";
  if (!already) {
    const url = outputUrls[0];
    if (!url) {
      await failJob(job, JobErrorCodes.PROVIDER_ERROR, opts, wallet, now, {
        sourceHint: job.providerId === "falai" ? undefined : "siray",
        err: new Error(`${job.providerId} SUCCESS tanpa URL output`),
      });
      return;
    }
    const sleep = opts.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
    const isUpscale =
      job.modelId.toLowerCase().includes("upscale") ||
      (job.mode === "i2i" && job.modelId.toLowerCase().includes("upscale"));
    let lastErr: unknown;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const fetched = await fetchBytes(url);
        let stored: FetchedBytes = fetched;
        try {
          stored = await optimizeImage(fetched, { isUpscale });
        } catch (err) {
          await appendProviderJobNote(job.providerId, `OPTIMIZE_SKIP jobId=${job.id} detail=${errorDetail(err)}`);
        }
        outputContentType = stored.contentType;
        const ext = extensionFor(stored.contentType);
        const key = `outputs/${job.userId}/${job.id}.${ext}`;
        await opts.storage.put({ key, body: stored.body, contentType: stored.contentType });
        await opts.store.putOutputAsset(job.id, {
          storageKey: key,
          contentType: stored.contentType,
          bytes: stored.body.byteLength,
          sha256: sha256Hex(stored.body),
          expiresAt: new Date(now().getTime() + RETENTION_MS),
        });
        await appendProviderJobNote(
          job.providerId,
          `STORED jobId=${job.id} key=${key} bytes=${stored.body.byteLength} type=${stored.contentType}`,
        );
        lastErr = undefined;
        break;
      } catch (err) {
        lastErr = err;
        const detail = errorDetail(err);
        const classified = classifyJobFailure(JobErrorCodes.OUTPUT_COPY_FAILED, err);
        await appendProviderJobNote(
          job.providerId,
          `COPY_RETRY jobId=${job.id} attempt=${attempt} source=${classified.source} url=${url} message=${classified.message}`,
        );
        if (isPermanentStorageError(err)) break;
        if (attempt < 3) await sleep(1500 * attempt);
      }
    }
    if (lastErr) {
      const classified = classifyJobFailure(JobErrorCodes.OUTPUT_COPY_FAILED, lastErr);
      await appendProviderJobNote(
        job.providerId,
        `COPY_FAILED jobId=${job.id} source=${classified.source} url=${url} message=${classified.message} hint=${classified.hint}`,
      );
      console.error(formatFailureLog(classified, { jobId: job.id, phase: "copy" }));
      if (isTerminalProviderError(lastErr) || isRetryableProviderError(lastErr)) throw lastErr;
      throw new RetryableProviderError(`output copy failed: ${classified.message}`, { cause: lastErr });
    }
  }

  await wallet.captureJob({ userId: job.userId, jobId: job.id, amount: job.cost });
  const cooldownSeconds = await opts.store.cooldownSeconds();
  const nextGenerateAt =
    cooldownSeconds > 0 ? new Date(now().getTime() + cooldownSeconds * 1000) : null;
  await opts.store.succeed(job.id, { userId: job.userId, finishedAt: now(), nextGenerateAt });
  if (opts.redis) {
    try {
      await opts.redis.publish(
        `job-events:${job.id}`,
        JSON.stringify({
          jobId: job.id,
          status: "succeeded",
          progressPct: 100,
          nextGenerateAt: nextGenerateAt ? nextGenerateAt.toISOString() : null,
          output: {
            url: `/customer/generated/${job.id}/file`,
            contentType: outputContentType,
            createdAt: now().toISOString(),
          },
        }),
      );
    } catch {}
  }
  if (opts.circuitBreaker) {
    const started = job.startedAt ? job.startedAt.getTime() : now().getTime();
    const elapsedMs = Math.max(0, now().getTime() - started);
    await opts.circuitBreaker.recordSuccess(elapsedMs);
  }
  console.log(JSON.stringify({ event: "job.completed", jobId: job.id, status: "succeeded" }));
  await appendProviderJobNote(job.providerId, `RESULT=succeeded jobId=${job.id}`);
}

async function failJob(
  job: GenerateJobRecord,
  errorCode: string,
  opts: ProcessGenerateJobOpts,
  wallet: WalletPort,
  now: () => Date,
  extra?: { err?: unknown; sourceHint?: "siray" | "storage" | "app" },
) {
  await wallet.releaseJob({ userId: job.userId, jobId: job.id, amount: job.cost });
  await opts.store.fail(job.id, { errorCode, finishedAt: now() });
  const classified = classifyJobFailure(errorCode, extra?.err);
  if (extra?.sourceHint && classified.source !== extra.sourceHint && !extra.err) {
    classified.source = extra.sourceHint;
  }
  if (opts.circuitBreaker) {
    if (errorCode !== JobErrorCodes.PROVIDER_POLICY && errorCode !== JobErrorCodes.CIRCUIT_BREAKER_OPEN) {
      const started = job.startedAt ? job.startedAt.getTime() : now().getTime();
      const elapsedMs = Math.max(0, now().getTime() - started);
      await opts.circuitBreaker.recordFailure(errorCode, elapsedMs);
    }
  }
  const errorMessage =
    errorCode === JobErrorCodes.CIRCUIT_BREAKER_OPEN
      ? "Server GPU sedang mengalami antrian padat. Kredit Anda telah dikembalikan 100% otomatis. Silakan coba beberapa saat lagi."
      : classified.message;
  if (opts.redis) {
    try {
      await opts.redis.publish(
        `job-events:${job.id}`,
        JSON.stringify({
          jobId: job.id,
          status: "failed",
          errorCode,
          errorMessage,
        }),
      );
    } catch {}
  }
  console.error(formatFailureLog(classified, { jobId: job.id, status: "failed" }));
  await appendProviderJobNote(job.providerId, formatFailureNote(classified, job.id));
}

function errorDetail(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = err.cause instanceof Error ? err.cause.message : "";
  return cause ? `${err.name}: ${err.message} (${cause})` : `${err.name}: ${err.message}`;
}

function isOutputCopyError(err: unknown): boolean {
  const text = errorDetail(err);
  return /output copy|output download|HeadBucket|NoSuchBucket|ENOTFOUND|ECONNREFUSED|S3|storage|credentials/i.test(text);
}

function isPermanentStorageError(err: unknown): boolean {
  const text = errorDetail(err);
  return /credentials|InvalidAccessKeyId|SignatureDoesNotMatch|ExpiredToken|AccessDenied|STORAGE_ACCESS_KEY/i.test(
    text,
  );
}

function shouldDeferCopy(job: GenerateJobRecord, err: unknown): boolean {
  if (!job.providerJobId) return false;
  return isOutputCopyError(err) || cachedOutputUrls(job.params).length > 0;
}

async function deferCopy(job: GenerateJobRecord, err: unknown): Promise<void> {
  const classified = classifyJobFailure(JobErrorCodes.OUTPUT_COPY_FAILED, err);
  await appendProviderJobNote(
    job.providerId,
    `COPY_DEFERRED jobId=${job.id} source=${classified.source} message=${classified.message} hold=kept`,
  );
  console.warn(
    JSON.stringify({
      event: "job.copy_deferred",
      jobId: job.id,
      source: classified.source,
      errorCode: classified.errorCode,
      message: classified.message,
    }),
  );
}

function cachedOutputUrls(params: Record<string, unknown>): string[] {
  const raw = params.providerOutputUrls;
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string" && item.length > 0);
}

function isNetworkLike(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toUpperCase();
  return msg.includes("ECONNRESET") || msg.includes("ETIMEDOUT") || msg.includes("ENOTFOUND") || msg.includes("FETCH");
}

function sha256Hex(body: Uint8Array): string {
  return createHash("sha256").update(body).digest("hex");
}
