import Fastify from "fastify";
import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { CircuitBreaker, type GenerationProvider } from "@ai-gen-free/core";
import { createObjectStorageFromEnv, objectStorageParamsFromEnv } from "@ai-gen-free/storage";
import { SirayProvider } from "@ai-gen-free/providers-siray";
import { FalProvider } from "@ai-gen-free/providers-fal";
import { DummyProvider } from "./dummy.js";
import { fetchOutputBytes, fetchWithSirayAuth } from "./fetch-output.js";
import { processGenerateJob } from "./process-job.js";
import { recoverCopyPendingJobs, RECOVER_EVERY_MS } from "./recover-copy.js";
import { appendSirayTrace, runWithSirayJobLog } from "./siray-file-log.js";
import { appendFalTrace, runWithFalJobLog } from "./fal-file-log.js";
import { createPrismaGenerateStore } from "./store.js";
import {
  RETENTION_EVERY_MS,
  createPrismaRetentionStore,
  runRetentionSweep,
} from "./retention.js";
import { processLegalBroadcastJob } from "./legal-notify.js";
import { createLegalMailer } from "./legal-mailer.js";

const healthPort = Number(process.env.WORKER_HEALTH_PORT ?? 3002);
const redisUrl = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
const concurrency = Number(process.env.WORKER_CONCURRENCY ?? 3);

const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
const circuitBreaker = new CircuitBreaker({
  providerId: "siray",
  failureThreshold: 3,
  cooldownMs: Number(process.env.CIRCUIT_BREAKER_COOLDOWN_MS ?? 90_000),
  redis: connection,
});
const storageParams = objectStorageParamsFromEnv();
let storage;
try {
  storage = createObjectStorageFromEnv();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(
    JSON.stringify({
      event: "worker.storage",
      source: "storage",
      ok: false,
      driver: storageParams.driver,
      endpointHost: hostOf(storageParams.endpoint),
      bucket: storageParams.bucket ?? null,
      hasCredentials: Boolean(storageParams.accessKeyId && storageParams.secretAccessKey),
      message,
      hint: "Cloudflare Dashboard → R2 object storage → API Tokens. Access Key ID = STORAGE_ACCESS_KEY, Secret Access Key = STORAGE_SECRET_KEY. https://developers.cloudflare.com/r2/api/tokens/",
    }),
  );
  throw err;
}
console.log(
  JSON.stringify({
    event: "worker.storage",
    source: "storage",
    ok: true,
    driver: storage.driver,
    endpointHost: hostOf(storageParams.endpoint),
    bucket: storageParams.bucket ?? null,
    hasCredentials: Boolean(storageParams.accessKeyId && storageParams.secretAccessKey),
  }),
);
const store = createPrismaGenerateStore();

const sirayToken = process.env.SIRAY_API_TOKEN ?? "";
const falKey = process.env.FALAI_API_KEY ?? process.env.FAL_KEY ?? process.env.FAL_API_KEY ?? "";
const fetchBytes = (url: string) => fetchOutputBytes(url, fetchWithSirayAuth(sirayToken));

const falProviderInstance = new FalProvider({
  key: falKey,
  apiBase: process.env.FALAI_API_BASE ?? process.env.FAL_API_BASE,
  onTrace: (event) => appendFalTrace(event),
});

const providers = new Map<string, GenerationProvider>([
  ["dummy", new DummyProvider()],
  [
    "siray",
    new SirayProvider({
      token: sirayToken,
      apiBase: process.env.SIRAY_API_BASE,
      onTrace: (event) => appendSirayTrace(event),
    }),
  ],
  ["falai", falProviderInstance],
  ["fal", falProviderInstance],
]);

const queueName = "generate";
const queue = new Queue(queueName, { connection });
// Queue `retention` terpisah agar FIFO generate tidak terganjal.
const retentionConnection = connection.duplicate();
const retentionQueue = new Queue("retention", { connection: retentionConnection });
const retentionStore = createPrismaRetentionStore();

function backoffMs(attemptsMade: number): number {
  return Math.min(3000 * Math.max(1, attemptsMade), 15000);
}

const worker = new Worker(
  queueName,
  async (job) => {
    const jobId = typeof job.data?.jobId === "string" ? job.data.jobId : job.id;
    if (!jobId) throw new Error("generate job missing jobId");
    const maxAttempts = job.opts.attempts ?? 5;
    const lastAttempt = job.attemptsMade + 1 >= maxAttempts;
    await runWithSirayJobLog(jobId, () =>
      runWithFalJobLog(jobId, () =>
        processGenerateJob({
          jobId,
          providers,
          storage,
          store,
          redis: connection,
          circuitBreaker,
          lastAttempt,
          fetchBytes,
        }),
      ),
    );
    return { jobId };
  },
  {
    connection,
    concurrency,
    lockDuration: 300_000,
    stalledInterval: 30_000,
    settings: {
      backoffStrategy: (attemptsMade) => backoffMs(attemptsMade),
    },
  },
);

worker.on("error", (err) => {
  console.error("worker error", err);
});

const retentionWorker = new Worker(
  "retention",
  async () => {
    await runRetentionSweep({ store: retentionStore, storage });
  },
  { connection: retentionConnection, concurrency: 1 },
);

retentionWorker.on("error", (err) => {
  console.error("retention worker error", err);
});

// Queue `legal-notify` terisolasi untuk pengiriman email pembaruan klausul
const legalNotifyConnection = connection.duplicate();
const legalMailer = createLegalMailer();
const legalWorker = new Worker(
  "legal-notify",
  async (job) => {
    await processLegalBroadcastJob({
      data: job.data,
      mailer: legalMailer,
    });
    return { broadcastJobId: job.data.broadcastJobId };
  },
  {
    connection: legalNotifyConnection,
    concurrency: 1,
    lockDuration: 300_000,
    stalledInterval: 30_000,
  },
);

legalWorker.on("error", (err) => {
  console.error("legal-notify worker error", err);
});

await retentionQueue.upsertJobScheduler(
  "retention-sweep",
  { every: RETENTION_EVERY_MS },
  { name: "sweep", data: {} },
);

setInterval(() => {
  recoverCopyPendingJobs({ store, queue }).catch((err) => {
    console.error("recover-copy error", err);
  });
}, RECOVER_EVERY_MS).unref();

recoverCopyPendingJobs({ store, queue }).catch((err) => {
  console.error("recover-copy error", err);
});

worker.on("failed", async (job) => {
  if (!job) return;
  const maxAttempts = job.opts.attempts ?? 5;
  if (job.attemptsMade < maxAttempts) return;
  const jobId = typeof job.data?.jobId === "string" ? job.data.jobId : job.id;
  if (!jobId) return;
  try {
    await runWithSirayJobLog(jobId, () =>
      runWithFalJobLog(jobId, () =>
        processGenerateJob({
          jobId,
          providers,
          storage,
          store,
          redis: connection,
          circuitBreaker,
          lastAttempt: true,
          fetchBytes,
        }),
      ),
    );
  } catch (err) {
    console.error("worker fail-closed error", err);
  }
});

const app = Fastify({ logger: true });

app.get("/health", async () => {
  const cb = await circuitBreaker.getState();
  return {
    ok: true,
    service: "worker",
    queue: queueName,
    circuitBreaker: cb,
    waiting: await queue.getWaitingCount(),
    retentionWaiting: await retentionQueue.getWaitingCount(),
  };
});

const shutdown = async () => {
  await legalWorker.close();
  await worker.close();
  await retentionWorker.close();
  await queue.close();
  await retentionQueue.close();
  await legalNotifyConnection.quit();
  await retentionConnection.quit();
  await connection.quit();
  await app.close();
  process.exit(0);
};

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

await app.listen({ port: healthPort, host: "0.0.0.0" });

function hostOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
