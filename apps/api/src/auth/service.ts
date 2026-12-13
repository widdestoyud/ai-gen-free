import type { IncomingHttpHeaders } from "node:http";
import type { Session, SessionKind } from "@prisma/client";
import {
  AuthResponses,
  ErrorCodes,
  hashSecret,
  isAllowedEmailDomain,
  isDisposableEmail,
  isEmailFormat,
  normalizeEmail,
  randomOtp,
  randomToken,
  safeEqualHex,
  validatePassword,
  hashPassword,
  verifyPassword,
  RateLimitConfig,
  getOtpTtlMs,
  getPasswordResetTokenTtlMs,
  evaluatePasswordResetRequest,
  type PasswordResetDenial,
  validateIndonesianPhoneNumber,
  verifySessionBinding,
  type SessionBindingContext,
  type SupportCategory,
  type EmailPort,
} from "@ai-gen-free/core";
import { prisma } from "@ai-gen-free/db";
import { profileActivityMetadata } from "./spicy-source.js";
import type IORedis from "ioredis";
import { OAuth2Client } from "google-auth-library";
import { enforceRateLimit } from "./rate-limit.js";
import { recordUserActivity } from "../activity/service.js";
import {
  DEFAULT_TESTER_ACCOUNT_CONFIG,
  TESTER_ACCOUNT_KEY,
  type TesterAccountConfig,
} from "../admin/parse.js";
import {
  getCachedSession,
  setCachedSession,
  invalidateSession,
  invalidateUserSessions,
} from "../lib/cache.js";

export class AuthError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function appSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    throw new Error("SESSION_SECRET must be set (min 16 chars)");
  }
  return s;
}

/**
 * Atomic single-session creation & invalidation.
 * Enforces strictly ONE active session per user for the given kind:
 * 1. Acquires a pessimistic lock on the User row via SELECT ... FOR UPDATE.
 * 2. Revokes/deletes all prior sessions for that (userId, kind).
 * 3. Creates the new session record with tokenHash and TTL.
 * 4. Updates User metadata (lastLoginAt, lastDeviceId, emailVerifiedAt).
 */
export async function createSingleSession(opts: {
  userId: string;
  kind: SessionKind;
  tokenHash: string;
  ip: string;
  userAgent?: string;
  deviceId?: string;
  markEmailVerified?: boolean;
}): Promise<Session> {
  return await prisma.$transaction(async (tx) => {
    // Pessimistic row-lock ensures concurrent logins serialize strictly
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${opts.userId} FOR UPDATE`;

    // Atomically purge any existing sessions of this kind
    await tx.session.deleteMany({
      where: {
        userId: opts.userId,
        kind: opts.kind,
      },
    });

    // Create the single active session
    const session = await tx.session.create({
      data: {
        userId: opts.userId,
        kind: opts.kind,
        tokenHash: opts.tokenHash,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
        ip: opts.ip,
        userAgent: opts.userAgent,
      },
    });

    const updateData: Record<string, unknown> = {
      lastLoginAt: new Date(),
    };
    if (opts.deviceId) {
      updateData.lastDeviceId = opts.deviceId;
    }
    if (opts.markEmailVerified) {
      updateData.emailVerifiedAt = new Date();
    }

    await tx.user.update({
      where: { id: opts.userId },
      data: updateData,
    });

    return session;
  });

  void invalidateUserSessions(opts.userId);
  return session;
}

export function parseEmailOrThrow(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AuthError(AuthResponses.errors.INVALID_EMAIL.code, AuthResponses.errors.INVALID_EMAIL.message);
  }
  const email = normalizeEmail(raw);
  if (!isEmailFormat(email) || isDisposableEmail(email)) {
    throw new AuthError(AuthResponses.errors.INVALID_EMAIL.code, AuthResponses.errors.INVALID_EMAIL.message);
  }
  return email;
}

/**
 * Helper terpakai-ulang (reusable) untuk memastikan user dengan email terdaftar di database.
 * Melempar AuthError EMAIL_NOT_FOUND (A018, HTTP 404) jika email tidak ditemukan.
 */
export async function findUserOrThrow(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    throw new AuthError(
      AuthResponses.errors.EMAIL_NOT_FOUND.code,
      AuthResponses.errors.EMAIL_NOT_FOUND.message,
      AuthResponses.errors.EMAIL_NOT_FOUND.status,
    );
  }
  return user;
}

/**
 * A019 hanya jika request ini sudah membawa token/cookie sesi yang masih hidup.
 * Sesi lama di DB tanpa token pada request bukan "sudah login" — login baru akan
 * mengganti sesi itu (satu sesi). lastDeviceId kosong tidak boleh dianggap perangkat sama:
 * itu yang membuat login admin pertama gagal setelah percobaan Fastify sebelumnya.
 */
export async function ensureNotLoggedIn(
  optsOrUserId?:
    | string
    | {
        userId?: string;
        currentSessionToken?: string;
        kind?: SessionKind;
        deviceId?: string;
        lastDeviceId?: string;
      },
  currentSessionToken?: string,
  kindParam: SessionKind = "user",
  deviceIdParam?: string,
) {
  let token: string | undefined;
  let kind: SessionKind = kindParam;

  if (typeof optsOrUserId === "object" && optsOrUserId !== null) {
    token = optsOrUserId.currentSessionToken;
    kind = optsOrUserId.kind ?? "user";
  } else {
    token = currentSessionToken;
    kind = kindParam;
  }

  if (token) {
    const session = await userFromCookie(token, kind);
    if (session) {
      throw new AuthError(
        AuthResponses.errors.ALREADY_LOGGED_IN.code,
        AuthResponses.errors.ALREADY_LOGGED_IN.message,
        AuthResponses.errors.ALREADY_LOGGED_IN.status,
      );
    }
  }
}

/**
 * Registrasi user baru:
 * - Email wajib domain resmi (@gmail, @yahoo, @ymail)
 * - Password minimal 8 karakter, 1 huruf kapital, 1 angka
 * - Mengirim tautan verifikasi email ke user
 */
export async function registerUser(opts: {
  emailRaw: unknown;
  passwordRaw: unknown;
  ip: string;
  redis: IORedis;
  mailer: import("@ai-gen-free/core").EmailPort;
}): Promise<{ message: string; email: string }> {
  const email = parseEmailOrThrow(opts.emailRaw);

  // Validasi domain whitelist
  if (!isAllowedEmailDomain(email)) {
    throw new AuthError(
      AuthResponses.errors.INVALID_EMAIL_DOMAIN.code,
      AuthResponses.errors.INVALID_EMAIL_DOMAIN.message,
      AuthResponses.errors.INVALID_EMAIL_DOMAIN.status,
    );
  }

  // Validasi kekuatan password
  const passCheck = validatePassword(opts.passwordRaw);
  if (!passCheck.valid) {
    throw new AuthError(
      AuthResponses.errors.WEAK_PASSWORD.code,
      passCheck.message ?? AuthResponses.errors.WEAK_PASSWORD.message,
      AuthResponses.errors.WEAK_PASSWORD.status,
    );
  }

  // Rate limit registrasi per IP
  const rl = await enforceRateLimit(opts.redis, `ratelimit:register:ip:${opts.ip}`, RateLimitConfig.register);
  if (!rl.allowed) {
    throw new AuthError(AuthResponses.errors.RATE_LIMITED.code, RateLimitConfig.register.message, 429);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.authProvider === "google") {
      throw new AuthError(
        AuthResponses.errors.AUTH_METHOD_MISMATCH.code,
        AuthResponses.errors.AUTH_METHOD_MISMATCH.message,
        AuthResponses.errors.AUTH_METHOD_MISMATCH.status,
      );
    }
    if (existing.emailVerifiedAt) {
      throw new AuthError(
        AuthResponses.errors.EMAIL_ALREADY_REGISTERED.code,
        AuthResponses.errors.EMAIL_ALREADY_REGISTERED.message,
        AuthResponses.errors.EMAIL_ALREADY_REGISTERED.status,
      );
    }
  }

  const passwordHash = await hashPassword(opts.passwordRaw as string);

  let userId: string;
  if (existing) {
    // User pernah daftar tapi belum verifikasi email -> perbarui password
    userId = existing.id;
    await prisma.user.update({
      where: { id: existing.id },
      data: { passwordHash },
    });
  } else {
    // User baru
    const created = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: "user",
        emailVerifiedAt: null,
        wallet: { create: {} },
      },
    });
    userId = created.id;
  }

  // Generate verification token (24 jam)
  const token = randomToken();
  const tokenHash = hashSecret(appSecret(), token);

  await prisma.$transaction([
    prisma.emailVerificationToken.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: new Date() },
    }),
    prisma.emailVerificationToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
      },
    }),
  ]);

  try {
    await opts.mailer.sendVerificationEmail(email, token);
  } catch (err) {
    const raw = err instanceof Error ? err.message : "";
    console.error("verification mail failed", raw);
    throw new AuthError(
      AuthResponses.errors.EMAIL_UNAVAILABLE.code,
      AuthResponses.errors.EMAIL_UNAVAILABLE.message,
      503,
    );
  }

  return {
    message: AuthResponses.success.REGISTER.message,
    email,
  };
}

/**
 * Validasi token email setelah mendaftar.
 */
export async function validateEmailToken(tokenRaw: unknown): Promise<{ message: string }> {
  if (typeof tokenRaw !== "string" || !tokenRaw.trim()) {
    throw new AuthError(
      AuthResponses.errors.VERIFICATION_TOKEN_INVALID.code,
      AuthResponses.errors.VERIFICATION_TOKEN_INVALID.message,
      400,
    );
  }

  const token = tokenRaw.trim();
  const tokenHash = hashSecret(appSecret(), token);

  const record = await prisma.emailVerificationToken.findFirst({
    where: {
      tokenHash,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
  });

  if (!record) {
    throw new AuthError(
      AuthResponses.errors.VERIFICATION_TOKEN_INVALID.code,
      AuthResponses.errors.VERIFICATION_TOKEN_INVALID.message,
      400,
    );
  }

  await prisma.$transaction([
    prisma.emailVerificationToken.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: new Date() },
    }),
  ]);

  return { message: AuthResponses.success.EMAIL_VERIFIED.message };
}

export async function getActiveTesterConfig(email: string): Promise<TesterAccountConfig | null> {
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: TESTER_ACCOUNT_KEY } });
    const raw = row?.value as Partial<TesterAccountConfig> | null | undefined;
    const config: TesterAccountConfig = {
      enabled: typeof raw?.enabled === "boolean" ? raw.enabled : DEFAULT_TESTER_ACCOUNT_CONFIG.enabled,
      email: typeof raw?.email === "string" && raw.email.trim() ? raw.email.trim().toLowerCase() : DEFAULT_TESTER_ACCOUNT_CONFIG.email,
      otp: typeof raw?.otp === "string" && /^\d{6}$/.test(raw.otp.trim()) ? raw.otp.trim() : DEFAULT_TESTER_ACCOUNT_CONFIG.otp,
      expiresAt: typeof raw?.expiresAt === "string" && !isNaN(new Date(raw.expiresAt).getTime()) ? raw.expiresAt : DEFAULT_TESTER_ACCOUNT_CONFIG.expiresAt,
    };

    if (!config.enabled) return null;
    if (config.email.toLowerCase() !== email.trim().toLowerCase()) return null;

    const expiresTime = new Date(config.expiresAt).getTime();
    if (Date.now() > expiresTime) return null;

    return config;
  } catch {
    return null;
  }
}

/**
 * Login user menggunakan email dan password:
 * - Menolak bila belum verifikasi email
 * - Deteksi ganti device / first login -> kirim OTP ke email
 * - Sesi tunggal (login sukses mencabut sesi lama)
 */
export async function loginUser(opts: {
  emailRaw: unknown;
  passwordRaw: unknown;
  deviceIdRaw?: unknown;
  sessionTokenRaw?: string;
  ip: string;
  userAgent?: string;
  headers?: IncomingHttpHeaders;
  redis: IORedis;
  mailer: import("@ai-gen-free/core").EmailPort;
}): Promise<
  | { requiresOtp: true; deviceId: string; message: string; email: string }
  | { requiresOtp: false; token: string; user: { id: string; email: string; role: "user" | "admin" }; message: string }
> {
  const email = parseEmailOrThrow(opts.emailRaw);
  if (typeof opts.passwordRaw !== "string" || !opts.passwordRaw) {
    throw new AuthError(AuthResponses.errors.INVALID_CREDENTIALS.code, AuthResponses.errors.INVALID_CREDENTIALS.message, 401);
  }

  // Mencegah login jika request membawa session token aktif
  await ensureNotLoggedIn({ currentSessionToken: opts.sessionTokenRaw, kind: "user" });

  const testerConfig = await getActiveTesterConfig(email);
  if (testerConfig) {
    const rl = await enforceRateLimit(opts.redis, `ratelimit:login:${email}:${opts.ip}`, RateLimitConfig.login);
    if (!rl.allowed) {
      throw new AuthError(AuthResponses.errors.RATE_LIMITED.code, RateLimitConfig.login.message, 429);
    }

    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          displayName: "Reviewer Tester (Payment Gateway)",
          role: "user",
          emailVerifiedAt: new Date(),
        },
      });
      await prisma.wallet.create({
        data: {
          userId: user.id,
          availableCached: 1000,
        },
      });
    }

    if (user.bannedAt) {
      throw new AuthError(AuthResponses.errors.FORBIDDEN.code, AuthResponses.errors.FORBIDDEN.message, 403);
    }

    const deviceId =
      typeof opts.deviceIdRaw === "string" && opts.deviceIdRaw.trim().length > 0
        ? opts.deviceIdRaw.trim()
        : hashSecret(appSecret(), `${opts.userAgent ?? "default-agent"}:${opts.ip}`);

    const codeHash = hashSecret(appSecret(), `${email}:${testerConfig.otp}`);

    await prisma.otpChallenge.updateMany({
      where: { email, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    await prisma.otpChallenge.create({
      data: {
        email,
        codeHash,
        expiresAt: new Date(Date.now() + getOtpTtlMs()),
        ip: opts.ip,
        attempts: 0,
      },
    });

    return {
      requiresOtp: true,
      deviceId,
      email,
      message: "Akun pengujian terdeteksi. Silakan masukkan kode OTP verifikasi.",
    };
  }

  const user = await findUserOrThrow(email);

  if (user.authProvider === "google") {
    throw new AuthError(
      AuthResponses.errors.AUTH_METHOD_MISMATCH.code,
      AuthResponses.errors.AUTH_METHOD_MISMATCH.message,
      AuthResponses.errors.AUTH_METHOD_MISMATCH.status,
    );
  }

  // Rate limit login attempt per email + IP
  const rl = await enforceRateLimit(opts.redis, `ratelimit:login:${email}:${opts.ip}`, RateLimitConfig.login);
  if (!rl.allowed) {
    throw new AuthError(AuthResponses.errors.RATE_LIMITED.code, RateLimitConfig.login.message, 429);
  }

  if (!user.passwordHash) {
    throw new AuthError(
      AuthResponses.errors.INVALID_CREDENTIALS.code,
      AuthResponses.errors.INVALID_CREDENTIALS.message,
      AuthResponses.errors.INVALID_CREDENTIALS.status,
    );
  }

  const validPassword = await verifyPassword(opts.passwordRaw, user.passwordHash);
  if (!validPassword) {
    throw new AuthError(
      AuthResponses.errors.INVALID_CREDENTIALS.code,
      AuthResponses.errors.INVALID_CREDENTIALS.message,
      AuthResponses.errors.INVALID_CREDENTIALS.status,
    );
  }

  if (!user.emailVerifiedAt) {
    throw new AuthError(AuthResponses.errors.EMAIL_NOT_VERIFIED.code, AuthResponses.errors.EMAIL_NOT_VERIFIED.message, 403);
  }

  if (user.bannedAt) {
    throw new AuthError(AuthResponses.errors.FORBIDDEN.code, AuthResponses.errors.FORBIDDEN.message, 403);
  }

  // Tentukan identifier device
  const deviceId =
    typeof opts.deviceIdRaw === "string" && opts.deviceIdRaw.trim().length > 0
      ? opts.deviceIdRaw.trim()
      : hashSecret(appSecret(), `${opts.userAgent ?? "default-agent"}:${opts.ip}`);

  // Mencegah login jika user sudah dalam posisi login pada perangkat ini
  await ensureNotLoggedIn({
    userId: user.id,
    currentSessionToken: opts.sessionTokenRaw,
    kind: "user",
    deviceId,
    lastDeviceId: user.lastDeviceId ?? undefined,
  });

  const isFirstLogin = !user.lastDeviceId || !user.lastLoginAt;
  const isDeviceChanged = user.lastDeviceId !== deviceId;

  // Jika login pertama kali ATAU ganti device -> kirim OTP untuk verifikasi perangkat
  if (isFirstLogin || isDeviceChanged) {
    const activeChallenge = await prisma.otpChallenge.findFirst({
      where: {
        email,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (activeChallenge) {
      return {
        requiresOtp: true,
        deviceId,
        email,
        message: "Login dari perangkat baru terdeteksi. Kode OTP sebelumnya masih berlaku dan telah dikirim ke email Anda.",
      };
    }

    // Rate limit pengiriman OTP (maks 3x per 30 menit)
    const otpRl = await enforceRateLimit(opts.redis, `ratelimit:otp:request:${email}`, RateLimitConfig.otpRequest);
    if (!otpRl.allowed) {
      throw new AuthError(AuthResponses.errors.RATE_LIMITED.code, RateLimitConfig.otpRequest.message, 429);
    }

    const code = randomOtp();
    const codeHash = hashSecret(appSecret(), `${email}:${code}`);

    await prisma.otpChallenge.updateMany({
      where: { email, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    await prisma.otpChallenge.create({
      data: {
        email,
        codeHash,
        expiresAt: new Date(Date.now() + getOtpTtlMs()),
        ip: opts.ip,
        attempts: 0,
      },
    });

    try {
      await opts.mailer.sendOtp(email, code);
    } catch (err) {
      const raw = err instanceof Error ? err.message : "";
      console.error("otp mail failed", raw);
      throw new AuthError(
        AuthResponses.errors.EMAIL_UNAVAILABLE.code,
        AuthResponses.errors.EMAIL_UNAVAILABLE.message,
        503,
      );
    }

    return {
      requiresOtp: true,
      deviceId,
      email,
      message: AuthResponses.errors.NEW_DEVICE_OTP_REQUIRED.message,
    };
  }

  // Jika device sama -> langsung masuk, cabut semua sesi lama (single session)
  const token = randomToken();
  const tokenHash = hashSecret(appSecret(), token);

  await createSingleSession({
    userId: user.id,
    kind: "user",
    tokenHash,
    ip: opts.ip,
    userAgent: opts.userAgent,
  });

  void recordUserActivity({
    userId: user.id,
    action: "auth.login",
    req: { ip: opts.ip, headers: opts.headers },
    clientInfo: { ip: opts.ip, os: opts.userAgent },
    metadata: { email: user.email, deviceId: user.lastDeviceId },
  });

  return {
    requiresOtp: false,
    token,
    user: { id: user.id, email: user.email, role: user.role },
    message: AuthResponses.success.LOGIN_SUCCESS.message,
  };
}

/**
 * Permintaan kirim ulang OTP (/auth/otp):
 * - Dibatasi maksimal 3x per 30 menit.
 */
export async function resendOtp(opts: {
  emailRaw: unknown;
  sessionTokenRaw?: string;
  ip: string;
  redis: IORedis;
  mailer: import("@ai-gen-free/core").EmailPort;
}): Promise<{ message: string }> {
  const email = parseEmailOrThrow(opts.emailRaw);

  const testerConfig = await getActiveTesterConfig(email);
  if (testerConfig) {
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          displayName: "Reviewer Tester (Payment Gateway)",
          role: "user",
          emailVerifiedAt: new Date(),
        },
      });
    }

    if (user.bannedAt) {
      throw new AuthError(AuthResponses.errors.FORBIDDEN.code, AuthResponses.errors.FORBIDDEN.message, 403);
    }

    const codeHash = hashSecret(appSecret(), `${email}:${testerConfig.otp}`);

    await prisma.otpChallenge.updateMany({
      where: { email, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    await prisma.otpChallenge.create({
      data: {
        email,
        codeHash,
        expiresAt: new Date(Date.now() + getOtpTtlMs()),
        ip: opts.ip,
        attempts: 0,
      },
    });

    return { message: "Kode OTP akun pengujian telah disiapkan." };
  }

  const user = await findUserOrThrow(email);
  if (user.authProvider === "google") {
    throw new AuthError(
      AuthResponses.errors.AUTH_METHOD_MISMATCH.code,
      AuthResponses.errors.AUTH_METHOD_MISMATCH.message,
      AuthResponses.errors.AUTH_METHOD_MISMATCH.status,
    );
  }
  if (user.bannedAt) {
    throw new AuthError(AuthResponses.errors.FORBIDDEN.code, AuthResponses.errors.FORBIDDEN.message, 403);
  }

  // Mencegah request OTP jika akun sudah dalam posisi login
  await ensureNotLoggedIn(user.id, opts.sessionTokenRaw);

  const activeChallenge = await prisma.otpChallenge.findFirst({
    where: {
      email,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  if (activeChallenge) {
    throw new AuthError(
      AuthResponses.errors.OTP_ACTIVE_EXISTING.code,
      AuthResponses.errors.OTP_ACTIVE_EXISTING.message,
      AuthResponses.errors.OTP_ACTIVE_EXISTING.status,
    );
  }

  // Rate limit: 3x per 30 menit
  const rl = await enforceRateLimit(opts.redis, `ratelimit:otp:request:${email}`, RateLimitConfig.otpRequest);
  if (!rl.allowed) {
    throw new AuthError(AuthResponses.errors.RATE_LIMITED.code, RateLimitConfig.otpRequest.message, 429);
  }

  const code = randomOtp();
  const codeHash = hashSecret(appSecret(), `${email}:${code}`);

  await prisma.otpChallenge.updateMany({
    where: { email, consumedAt: null },
    data: { consumedAt: new Date() },
  });

  await prisma.otpChallenge.create({
    data: {
      email,
      codeHash,
      expiresAt: new Date(Date.now() + getOtpTtlMs()),
      ip: opts.ip,
      attempts: 0,
    },
  });

  try {
    await opts.mailer.sendOtp(email, code);
  } catch (err) {
    const raw = err instanceof Error ? err.message : "";
    console.error("otp mail failed", raw);
    throw new AuthError(
      AuthResponses.errors.EMAIL_UNAVAILABLE.code,
      AuthResponses.errors.EMAIL_UNAVAILABLE.message,
      503,
    );
  }

  return { message: AuthResponses.success.OTP_SENT.message };
}

/**
 * Validasi OTP (/auth/otp-validation):
 * - Jika 3x salah input OTP -> kode OTP dikunci permanen
 * - Sukses validasi -> update lastDeviceId, cabut sesi lama (single session)
 */
export async function validateOtp(opts: {
  emailRaw: unknown;
  codeRaw: unknown;
  deviceIdRaw?: unknown;
  sessionTokenRaw?: string;
  ip: string;
  userAgent?: string;
  headers?: IncomingHttpHeaders;
  kind?: SessionKind;
}): Promise<{ token: string; user: { id: string; email: string; role: "user" | "admin" }; message: string }> {
  const email = parseEmailOrThrow(opts.emailRaw);
  const kind: SessionKind = opts.kind ?? "user";

  const user = await findUserOrThrow(email);
  if (user.bannedAt) {
    throw new AuthError(AuthResponses.errors.FORBIDDEN.code, AuthResponses.errors.FORBIDDEN.message, 403);
  }

  // Mencegah validasi OTP jika akun sudah dalam posisi login
  await ensureNotLoggedIn(user.id, opts.sessionTokenRaw);

  if (typeof opts.codeRaw !== "string" || !/^\d{6}$/.test(opts.codeRaw)) {
    throw new AuthError(AuthResponses.errors.OTP_INVALID.code, AuthResponses.errors.OTP_INVALID.message);
  }

  const challenge = await prisma.otpChallenge.findFirst({
    where: { email, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (!challenge) {
    throw new AuthError(AuthResponses.errors.OTP_INVALID.code, AuthResponses.errors.OTP_INVALID.message);
  }

  if (challenge.expiresAt.getTime() < Date.now()) {
    throw new AuthError(AuthResponses.errors.OTP_EXPIRED.code, AuthResponses.errors.OTP_EXPIRED.message);
  }

  // Jika sudah 3x salah sebelumnya, tolak langsung
  if (challenge.attempts >= RateLimitConfig.otpValidation.maxAttempts) {
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });
    throw new AuthError(AuthResponses.errors.OTP_LOCKED.code, RateLimitConfig.otpValidation.message, 429);
  }

  const expected = hashSecret(appSecret(), `${email}:${opts.codeRaw}`);
  if (!safeEqualHex(expected, challenge.codeHash)) {
    const newAttempts = challenge.attempts + 1;
    if (newAttempts >= RateLimitConfig.otpValidation.maxAttempts) {
      // Kunci permanen
      await prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: newAttempts, consumedAt: new Date() },
      });
      throw new AuthError(AuthResponses.errors.OTP_LOCKED.code, RateLimitConfig.otpValidation.message, 429);
    } else {
      await prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: newAttempts },
      });
      const remaining = RateLimitConfig.otpValidation.maxAttempts - newAttempts;
      throw new AuthError(
        AuthResponses.errors.OTP_INVALID.code,
        `Kode OTP salah. Sisa percobaan: ${remaining}x.`,
        400,
      );
    }
  }

  // OTP Benar -> Burn challenge
  await prisma.otpChallenge.update({
    where: { id: challenge.id },
    data: { consumedAt: new Date() },
  });
  await prisma.otpChallenge.updateMany({
    where: { email, consumedAt: null },
    data: { consumedAt: new Date() },
  });


  const deviceId =
    typeof opts.deviceIdRaw === "string" && opts.deviceIdRaw.trim().length > 0
      ? opts.deviceIdRaw.trim()
      : hashSecret(appSecret(), `${opts.userAgent ?? "default-agent"}:${opts.ip}`);

  // Sesi tunggal: cabut semua sesi lama
  const token = randomToken();
  const tokenHash = hashSecret(appSecret(), token);

  await createSingleSession({
    userId: user.id,
    kind,
    tokenHash,
    ip: opts.ip,
    userAgent: opts.userAgent,
    deviceId,
    markEmailVerified: !user.emailVerifiedAt,
  });

  void recordUserActivity({
    userId: user.id,
    action: "auth.otp_verify",
    req: { ip: opts.ip, headers: opts.headers },
    clientInfo: { ip: opts.ip, os: opts.userAgent },
    metadata: { email: user.email, deviceId },
  });

  return {
    token,
    user: { id: user.id, email: user.email, role: user.role },
    message: AuthResponses.success.OTP_VALIDATED.message,
  };
}

let googleOAuthClient: OAuth2Client | null = null;
function getGoogleOAuthClient(): OAuth2Client {
  if (!googleOAuthClient) {
    const clientId = process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID;
    googleOAuthClient = new OAuth2Client(clientId);
  }
  return googleOAuthClient;
}

/**
 * Login atau Registrasi menggunakan Google OAuth2 ID Token:
 * - Memverifikasi tanda tangan kriptografi token ke Google JWKS
 * - Memeriksa status bannedAt
 * - Mencegah login jika email sudah terdaftar via password (METHOD_MISMATCH)
 * - Registrasi otomatis + inisialisasi wallet untuk user baru
 * - Single session: mencabut sesi lama dan menerbitkan sesi baru
 */
export async function loginWithGoogle(opts: {
  idTokenRaw: unknown;
  deviceIdRaw?: unknown;
  ip: string;
  userAgent?: string;
  headers?: IncomingHttpHeaders;
  redis: IORedis;
}): Promise<{
  token: string;
  sid: string;
  user: { id: string; email: string; role: "user" | "admin"; displayName?: string | null; avatarUrl?: string | null };
  isNewUser: boolean;
  message: string;
}> {
  if (typeof opts.idTokenRaw !== "string" || !opts.idTokenRaw.trim()) {
    throw new AuthError(AuthResponses.errors.UNAUTHENTICATED.code, "Google ID token wajib disertakan.", 400);
  }

  const idToken = opts.idTokenRaw.trim();
  const clientId = process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error("AUTH_GOOGLE_ID or GOOGLE_CLIENT_ID must be set in environment variables");
  }

  // Rate limit Google login per IP
  const rl = await enforceRateLimit(opts.redis, `ratelimit:google-login:ip:${opts.ip}`, RateLimitConfig.login);
  if (!rl.allowed) {
    throw new AuthError(AuthResponses.errors.RATE_LIMITED.code, RateLimitConfig.login.message, 429);
  }

  let ticket;
  try {
    const client = getGoogleOAuthClient();
    ticket = await client.verifyIdToken({
      idToken,
      audience: clientId,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Verifikasi Google ID token gagal.";
    throw new AuthError(AuthResponses.errors.UNAUTHENTICATED.code, `Google OAuth gagal: ${msg}`, 401);
  }

  const payload = ticket.getPayload();
  if (!payload || !payload.sub || !payload.email) {
    throw new AuthError(AuthResponses.errors.UNAUTHENTICATED.code, "Payload Google token tidak valid.", 401);
  }

  if (!payload.email_verified) {
    throw new AuthError(AuthResponses.errors.FORBIDDEN.code, "Email Google belum diverifikasi oleh Google.", 403);
  }

  const googleSub = payload.sub;
  const email = normalizeEmail(payload.email);
  const displayName = payload.name || payload.given_name || null;
  const avatarUrl = payload.picture || null;

  const deviceId =
    typeof opts.deviceIdRaw === "string" && opts.deviceIdRaw.trim().length > 0
      ? opts.deviceIdRaw.trim()
      : hashSecret(appSecret(), `${opts.userAgent ?? "default-agent"}:${opts.ip}`);

  // Cari user berdasarkan googleSub terlebih dahulu, jika tidak ada cari by email
  let user = await prisma.user.findFirst({
    where: {
      OR: [{ googleSub }, { email }],
    },
  });

  let isNewUser = false;

  if (!user) {
    // User baru -> registrasi otomatis via Google
    isNewUser = true;
    user = await prisma.user.create({
      data: {
        email,
        authProvider: "google",
        googleSub,
        displayName,
        avatarUrl,
        role: "user",
        emailVerifiedAt: new Date(),
        lastLoginAt: new Date(),
        lastDeviceId: deviceId,
        wallet: { create: {} },
      },
    });
  } else {
    // User sudah ada
    if (user.bannedAt) {
      throw new AuthError(AuthResponses.errors.FORBIDDEN.code, AuthResponses.errors.FORBIDDEN.message, 403);
    }

    // Jika user terdaftar via password dan sudah verifikasi -> Method Mismatch
    if (user.authProvider === "password" && user.emailVerifiedAt) {
      throw new AuthError(
        AuthResponses.errors.AUTH_METHOD_MISMATCH.code,
        AuthResponses.errors.AUTH_METHOD_MISMATCH.message,
        AuthResponses.errors.AUTH_METHOD_MISMATCH.status,
      );
    }

    // Jika user terdaftar via password tapi belum verifikasi email -> Transisi ambil alih ke Google
    if (user.authProvider === "password" && !user.emailVerifiedAt) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          authProvider: "google",
          googleSub,
          passwordHash: null,
          emailVerifiedAt: new Date(),
          displayName: user.displayName || displayName,
          avatarUrl: user.avatarUrl || avatarUrl,
          lastLoginAt: new Date(),
          lastDeviceId: deviceId,
        },
      });
    } else {
      // User Google yang sudah ada -> update last login info & avatar
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleSub,
          lastLoginAt: new Date(),
          lastDeviceId: deviceId,
          displayName: user.displayName || displayName,
          avatarUrl: avatarUrl || user.avatarUrl,
        },
      });
    }
  }

  // Sesi tunggal: cabut semua sesi lama user dengan kind "user"
  const token = randomToken();
  const tokenHash = hashSecret(appSecret(), token);

  const session = await createSingleSession({
    userId: user.id,
    kind: "user",
    tokenHash,
    ip: opts.ip,
    userAgent: opts.userAgent,
    deviceId,
  });

  void recordUserActivity({
    userId: user.id,
    action: isNewUser ? "auth.google.register" : "auth.google.login",
    req: { ip: opts.ip, headers: opts.headers },
    clientInfo: { ip: opts.ip, os: opts.userAgent },
    metadata: { email: user.email, googleSub, deviceId, isNewUser },
  });

  return {
    token,
    sid: session.id,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
    },
    isNewUser,
    message: isNewUser ? "Pendaftaran via Google berhasil." : "Berhasil masuk dengan Google.",
  };
}

/**
 * Ambil data profil user saat ini (IDOR SAFE: identitas dari session.userId).
 */
export async function getUserProfile(userId: string) {
  const [user, uploadsCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        authProvider: true,
        phoneNumber: true,
        ktp: true,
        address: true,
        gender: true,
        role: true,
        nextGenerateAt: true,
        emailVerifiedAt: true,
        uploadPolicyAcceptedAt: true,
        dateOfBirth: true,
        spicyModeAcceptedAt: true,
        spicyModeEnabled: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.upload.count({
      where: { userId, deletedAt: null },
    }),
  ]);
  if (!user) {
    throw new AuthError(AuthResponses.errors.UNAUTHENTICATED.code, AuthResponses.errors.UNAUTHENTICATED.message, 401);
  }
  return {
    ...user,
    hasUploads: uploadsCount > 0,
    uploadPolicyAcceptedAt: user.uploadPolicyAcceptedAt?.toISOString() ?? null,
    dateOfBirth: user.dateOfBirth ? user.dateOfBirth.toISOString().slice(0, 10) : null,
    spicyModeAcceptedAt: user.spicyModeAcceptedAt?.toISOString() ?? null,
    spicyModeEnabled: user.spicyModeEnabled,
    nextGenerateAt: user.nextGenerateAt?.toISOString() ?? null,
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

/**
 * Update data profil user (IDOR SAFE: identitas mutlak dari session.userId).
 * Parameter userId dari request body atau query sengaja diabaikan.
 */
export async function updateUserProfile(
  userId: string,
  data: {
    displayName?: unknown;
    phoneNumber?: unknown;
    ktp?: unknown;
    address?: unknown;
    gender?: unknown;
    email?: unknown;
    acceptUploadPolicy?: unknown;
    dateOfBirth?: unknown;
    spicyModeEnabled?: unknown;
    spicyModeSource?: unknown;
  },
) {
  const updateData: {
    displayName?: string;
    phoneNumber?: string;
    ktp?: string;
    address?: string;
    gender?: string;
    email?: string;
    uploadPolicyAcceptedAt?: Date;
    dateOfBirth?: Date | null;
    spicyModeAcceptedAt?: Date;
    spicyModeEnabled?: boolean;
  } = {};

  if (data.acceptUploadPolicy === true) {
    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: { uploadPolicyAcceptedAt: true },
    });
    if (existing && !existing.uploadPolicyAcceptedAt) {
      updateData.uploadPolicyAcceptedAt = new Date();
    }
  }

  let parsedDob: Date | null | undefined = undefined;
  if (data.dateOfBirth !== undefined) {
    if (typeof data.dateOfBirth === "string") {
      const cleanDob = data.dateOfBirth.trim();
      if (cleanDob.length === 0) {
        updateData.dateOfBirth = null;
        parsedDob = null;
      } else {
        const parsed = new Date(cleanDob);
        if (isNaN(parsed.getTime()) || parsed.getTime() > Date.now() || parsed.getUTCFullYear() < 1900) {
          throw new AuthError(AuthResponses.errors.PROFILE_INVALID.code, "Format tanggal lahir tidak valid.");
        }
        updateData.dateOfBirth = parsed;
        parsedDob = parsed;
      }
    } else if (data.dateOfBirth === null) {
      updateData.dateOfBirth = null;
      parsedDob = null;
    }
  }

  if (typeof data.spicyModeEnabled === "boolean") {
    if (data.spicyModeEnabled === true) {
      let effectiveDob = parsedDob;
      let existingSpicyAcceptedAt: Date | null = null;
      if (effectiveDob === undefined) {
        const existing = await prisma.user.findUnique({
          where: { id: userId },
          select: { dateOfBirth: true, spicyModeAcceptedAt: true },
        });
        effectiveDob = existing?.dateOfBirth ?? null;
        existingSpicyAcceptedAt = existing?.spicyModeAcceptedAt ?? null;
      } else {
        const existing = await prisma.user.findUnique({
          where: { id: userId },
          select: { spicyModeAcceptedAt: true },
        });
        existingSpicyAcceptedAt = existing?.spicyModeAcceptedAt ?? null;
      }

      if (!effectiveDob) {
        throw new AuthError(AuthResponses.errors.DOB_REQUIRED.code, AuthResponses.errors.DOB_REQUIRED.message, 400);
      }

      const now = new Date();
      let age = now.getUTCFullYear() - effectiveDob.getUTCFullYear();
      const m = now.getUTCMonth() - effectiveDob.getUTCMonth();
      if (m < 0 || (m === 0 && now.getUTCDate() < effectiveDob.getUTCDate())) {
        age--;
      }

      if (age < 18) {
        throw new AuthError(AuthResponses.errors.UNDERAGE.code, AuthResponses.errors.UNDERAGE.message, 400);
      }

      if (!existingSpicyAcceptedAt) {
        updateData.spicyModeAcceptedAt = new Date();
      }
      updateData.spicyModeEnabled = true;
    } else {
      updateData.spicyModeEnabled = false;
    }
  }

  if (typeof data.email === "string" && data.email.trim().length > 0) {
    const cleanEmail = parseEmailOrThrow(data.email);
    if (!isAllowedEmailDomain(cleanEmail)) {
      throw new AuthError(
        AuthResponses.errors.INVALID_EMAIL_DOMAIN.code,
        AuthResponses.errors.INVALID_EMAIL_DOMAIN.message,
        AuthResponses.errors.INVALID_EMAIL_DOMAIN.status,
      );
    }
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing && existing.id !== userId) {
      throw new AuthError(
        AuthResponses.errors.EMAIL_ALREADY_REGISTERED.code,
        AuthResponses.errors.EMAIL_ALREADY_REGISTERED.message,
        AuthResponses.errors.EMAIL_ALREADY_REGISTERED.status,
      );
    }
    updateData.email = cleanEmail;
  }

  if (typeof data.displayName === "string") {
    const clean = data.displayName.trim();
    if (clean.length > 50) {
      throw new AuthError(AuthResponses.errors.PROFILE_INVALID.code, "Nama tampilan maksimal 50 karakter.");
    }
    updateData.displayName = clean;
  }

  if (typeof data.phoneNumber === "string") {
    const cleanPhone = data.phoneNumber.trim();
    if (cleanPhone.length > 0) {
      const phoneValidation = validateIndonesianPhoneNumber(cleanPhone);
      if (!phoneValidation.valid) {
        throw new AuthError(
          AuthResponses.errors.PROFILE_INVALID.code,
          phoneValidation.error ?? "Nomor telepon tidak valid.",
        );
      }
      updateData.phoneNumber = phoneValidation.normalized!;
    } else {
      updateData.phoneNumber = "";
    }
  }

  if (typeof data.ktp === "string") {
    const cleanKtp = data.ktp.trim();
    if (cleanKtp.length > 0) {
      if (!/^\d{16}$/.test(cleanKtp)) {
        throw new AuthError(AuthResponses.errors.PROFILE_INVALID.code, "Nomor KTP harus terdiri dari 16 digit angka.");
      }
      updateData.ktp = cleanKtp;
    } else {
      updateData.ktp = "";
    }
  }

  if (typeof data.address === "string") {
    const cleanAddr = data.address.trim();
    if (cleanAddr.length > 255) {
      throw new AuthError(AuthResponses.errors.PROFILE_INVALID.code, "Alamat maksimal 255 karakter.");
    }
    updateData.address = cleanAddr;
  }

  if (typeof data.gender === "string") {
    const cleanGender = data.gender.trim();
    if (cleanGender.length > 20) {
      throw new AuthError(AuthResponses.errors.PROFILE_INVALID.code, "Jenis kelamin maksimal 20 karakter.");
    }
    updateData.gender = cleanGender;
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: updateData,
    select: {
      id: true,
      email: true,
      displayName: true,
      phoneNumber: true,
      ktp: true,
      address: true,
      gender: true,
      role: true,
      emailVerifiedAt: true,
      uploadPolicyAcceptedAt: true,
      dateOfBirth: true,
      spicyModeAcceptedAt: true,
      spicyModeEnabled: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  void recordUserActivity({
    userId,
    action: "profile.updated",
    req: (data as any)?.req,
    metadata: profileActivityMetadata(Object.keys(updateData), data.spicyModeSource, updateData.spicyModeEnabled),
  });

  return {
    user: {
      ...user,
      uploadPolicyAcceptedAt: user.uploadPolicyAcceptedAt?.toISOString() ?? null,
      dateOfBirth: user.dateOfBirth ? user.dateOfBirth.toISOString().slice(0, 10) : null,
      spicyModeAcceptedAt: user.spicyModeAcceptedAt?.toISOString() ?? null,
      spicyModeEnabled: user.spicyModeEnabled,
      emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    },
    message: AuthResponses.success.PROFILE_UPDATED.message,
  };
}



export async function userFromCookie(
  token: string | undefined,
  kind: SessionKind,
  context?: SessionBindingContext,
) {
  if (!token) return null;
  const tokenHash = hashSecret(appSecret(), token);

  // 1. Try Redis cache
  let session = await getCachedSession(tokenHash);

  // 2. Fall back to PostgreSQL if cache miss
  if (!session) {
    session = await prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (session && session.kind === kind && session.expiresAt.getTime() >= Date.now()) {
      void setCachedSession(tokenHash, session);
    }
  }

  if (!session || session.kind !== kind || session.expiresAt.getTime() < Date.now()) {
    if (session && session.expiresAt.getTime() < Date.now()) {
      // Lazy cleanup of expired session
      void prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      void invalidateSession(tokenHash);
    }
    return null;
  }
  if (session.user.bannedAt) return null;
  if (kind === "admin" && session.user.role !== "admin") return null;

  if (context) {
    const check = verifySessionBinding(session, context);
    if (!check.valid) {
      return null;
    }
  }

  return session;
}


export async function logout(token: string | undefined, kind: SessionKind) {
  if (!token) return;
  const tokenHash = hashSecret(appSecret(), token);
  await prisma.session.deleteMany({ where: { tokenHash, kind } });
  void invalidateSession(tokenHash);
}

export function parseAdminIdentifier(raw: unknown): { identifier: string; internalEmail: string } {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new AuthError(AuthResponses.errors.INVALID_EMAIL.code, "Username atau email wajib diisi.");
  }
  const clean = raw.trim();
  if (clean.includes("@")) {
    const email = normalizeEmail(clean);
    if (!isEmailFormat(email)) {
      throw new AuthError(AuthResponses.errors.INVALID_EMAIL.code, AuthResponses.errors.INVALID_EMAIL.message);
    }
    return { identifier: email, internalEmail: email };
  } else {
    if (clean.length < 3) {
      throw new AuthError(AuthResponses.errors.INVALID_EMAIL.code, "Username minimal 3 karakter.");
    }
    const cleanUser = clean.toLowerCase();
    return { identifier: cleanUser, internalEmail: `${cleanUser}@admin.local` };
  }
}

/**
 * Login admin menggunakan username (atau email) dan password (tanpa OTP & verifikasi email):
 * - Memastikan user.role === "admin"
 * - Membuat sesi kind "admin" dan mengembalikan token
 */
export async function loginAdmin(opts: {
  usernameRaw?: unknown;
  emailRaw?: unknown;
  passwordRaw: unknown;
  deviceIdRaw?: unknown;
  sessionTokenRaw?: string;
  ip: string;
  userAgent?: string;
  redis: IORedis;
}): Promise<{ token: string; user: { id: string; username: string; role: "admin" }; message: string }> {
  // Mencegah login jika request membawa session token admin aktif
  await ensureNotLoggedIn({ currentSessionToken: opts.sessionTokenRaw, kind: "admin" });

  const { identifier, internalEmail } = parseAdminIdentifier(opts.usernameRaw ?? opts.emailRaw);
  if (typeof opts.passwordRaw !== "string" || !opts.passwordRaw) {
    throw new AuthError(AuthResponses.errors.INVALID_CREDENTIALS.code, AuthResponses.errors.INVALID_CREDENTIALS.message, 401);
  }

  // Rate limit admin login per IP + identifier
  const rl = await enforceRateLimit(opts.redis, `ratelimit:admin:login:${identifier}:${opts.ip}`, RateLimitConfig.login);
  if (!rl.allowed) {
    throw new AuthError(AuthResponses.errors.RATE_LIMITED.code, RateLimitConfig.login.message, 429);
  }

  const user = await prisma.user.findFirst({
    where: {
      role: "admin",
      OR: [
        { email: { equals: internalEmail, mode: "insensitive" } },
        { email: { equals: identifier, mode: "insensitive" } },
        { email: { startsWith: `${identifier}@`, mode: "insensitive" } },
      ],
    },
  });

  if (!user) {
    throw new AuthError(AuthResponses.errors.INVALID_CREDENTIALS.code, AuthResponses.errors.INVALID_CREDENTIALS.message, 401);
  }

  if (user.role !== "admin") {
    throw new AuthError(AuthResponses.errors.FORBIDDEN.code, "Akun Anda tidak memiliki hak akses sebagai admin.", 403);
  }

  if (user.bannedAt) {
    throw new AuthError(AuthResponses.errors.FORBIDDEN.code, AuthResponses.errors.FORBIDDEN.message, 403);
  }

  if (!user.passwordHash) {
    throw new AuthError(AuthResponses.errors.INVALID_CREDENTIALS.code, AuthResponses.errors.INVALID_CREDENTIALS.message, 401);
  }

  const validPassword = await verifyPassword(opts.passwordRaw, user.passwordHash);
  if (!validPassword) {
    throw new AuthError(AuthResponses.errors.INVALID_CREDENTIALS.code, AuthResponses.errors.INVALID_CREDENTIALS.message, 401);
  }

  const deviceId =
    typeof opts.deviceIdRaw === "string" && opts.deviceIdRaw.trim().length > 0
      ? opts.deviceIdRaw.trim()
      : hashSecret(appSecret(), `${opts.userAgent ?? "default-agent"}:${opts.ip}`);

  // Mencegah login jika admin sudah dalam posisi login pada perangkat ini
  await ensureNotLoggedIn({
    userId: user.id,
    currentSessionToken: opts.sessionTokenRaw,
    kind: "admin",
    deviceId,
    lastDeviceId: user.lastDeviceId ?? undefined,
  });

  const token = randomToken();
  const tokenHash = hashSecret(appSecret(), token);

  await createSingleSession({
    userId: user.id,
    kind: "admin",
    tokenHash,
    ip: opts.ip,
    userAgent: opts.userAgent,
    deviceId,
  });

  return {
    token,
    user: { id: user.id, username: identifier, role: "admin" },
    message: AuthResponses.success.ADMIN_LOGIN_SUCCESS.message,
  };
}

/**
 * Registrasi admin baru via username (atau email) & password:
 * - role: "admin", emailVerifiedAt: new Date() (tanpa OTP/verifikasi email)
 */
export async function registerAdmin(opts: {
  usernameRaw?: unknown;
  emailRaw?: unknown;
  passwordRaw: unknown;
  ip: string;
  redis: IORedis;
}): Promise<{ message: string; user: { id: string; username: string; role: string } }> {
  const { identifier, internalEmail } = parseAdminIdentifier(opts.usernameRaw ?? opts.emailRaw);

  if (internalEmail.includes("@") && !internalEmail.endsWith("@admin.local")) {
    if (!isAllowedEmailDomain(internalEmail)) {
      throw new AuthError(
        AuthResponses.errors.INVALID_EMAIL_DOMAIN.code,
        AuthResponses.errors.INVALID_EMAIL_DOMAIN.message,
        AuthResponses.errors.INVALID_EMAIL_DOMAIN.status,
      );
    }
  }

  const passCheck = validatePassword(opts.passwordRaw);
  if (!passCheck.valid) {
    throw new AuthError(
      AuthResponses.errors.WEAK_PASSWORD.code,
      passCheck.message ?? AuthResponses.errors.WEAK_PASSWORD.message,
      AuthResponses.errors.WEAK_PASSWORD.status,
    );
  }

  const rl = await enforceRateLimit(opts.redis, `ratelimit:register:ip:${opts.ip}`, RateLimitConfig.register);
  if (!rl.allowed) {
    throw new AuthError(AuthResponses.errors.RATE_LIMITED.code, RateLimitConfig.register.message, 429);
  }

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email: internalEmail }, { email: identifier }],
    },
  });
  if (existing) {
    throw new AuthError(
      AuthResponses.errors.EMAIL_ALREADY_REGISTERED.code,
      "Username atau email ini sudah terdaftar.",
      AuthResponses.errors.EMAIL_ALREADY_REGISTERED.status,
    );
  }

  const passwordHash = await hashPassword(opts.passwordRaw as string);

  const created = await prisma.user.create({
    data: {
      email: internalEmail,
      passwordHash,
      role: "admin",
      emailVerifiedAt: new Date(),
      wallet: { create: {} },
    },
  });

  return {
    message: AuthResponses.success.ADMIN_REGISTER_SUCCESS.message,
    user: {
      id: created.id,
      username: identifier,
      role: created.role,
    },
  };
}

function throwPasswordResetDenied(reason: PasswordResetDenial): never {
  if (reason === "EMAIL_NOT_FOUND") {
    throw new AuthError(
      AuthResponses.errors.EMAIL_NOT_FOUND.code,
      AuthResponses.errors.EMAIL_NOT_FOUND.message,
      AuthResponses.errors.EMAIL_NOT_FOUND.status,
    );
  }
  if (reason === "FORBIDDEN") {
    throw new AuthError(
      AuthResponses.errors.FORBIDDEN.code,
      AuthResponses.errors.FORBIDDEN.message,
      AuthResponses.errors.FORBIDDEN.status,
    );
  }
  if (reason === "PASSWORD_RESET_COOLDOWN") {
    throw new AuthError(
      AuthResponses.errors.PASSWORD_RESET_COOLDOWN.code,
      AuthResponses.errors.PASSWORD_RESET_COOLDOWN.message,
      AuthResponses.errors.PASSWORD_RESET_COOLDOWN.status,
    );
  }
  throw new AuthError(
    AuthResponses.errors.PASSWORD_RESET_PENDING.code,
    AuthResponses.errors.PASSWORD_RESET_PENDING.message,
    AuthResponses.errors.PASSWORD_RESET_PENDING.status,
  );
}

function parseResetTokenOrThrow(tokenRaw: unknown): string {
  if (typeof tokenRaw !== "string" || !tokenRaw.trim()) {
    throw new AuthError(
      AuthResponses.errors.PASSWORD_RESET_TOKEN_INVALID.code,
      AuthResponses.errors.PASSWORD_RESET_TOKEN_INVALID.message,
      AuthResponses.errors.PASSWORD_RESET_TOKEN_INVALID.status,
    );
  }
  return tokenRaw.trim();
}

async function findLivePasswordResetToken(token: string) {
  const tokenHash = hashSecret(appSecret(), token);
  const record = await prisma.passwordResetToken.findFirst({
    where: {
      tokenHash,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
  });
  if (!record) {
    throw new AuthError(
      AuthResponses.errors.PASSWORD_RESET_TOKEN_INVALID.code,
      AuthResponses.errors.PASSWORD_RESET_TOKEN_INVALID.message,
      AuthResponses.errors.PASSWORD_RESET_TOKEN_INVALID.status,
    );
  }
  return record;
}

/**
 * Permintaan reset kata sandi:
 * - Email belum terdaftar / belum verifikasi / tanpa password → A018
 * - Rate limit per IP (default 3x / jam) dari RateLimitConfig.passwordResetIp
 * - Token pending belum dikonfirmasi → A021 (1 jam, config)
 * - Password baru saja diganti → A022 (24 jam, config)
 */
export async function requestPasswordReset(opts: {
  emailRaw: unknown;
  ip: string;
  redis: IORedis;
  mailer: import("@ai-gen-free/core").EmailPort;
}): Promise<{ message: string; email: string }> {
  const email = parseEmailOrThrow(opts.emailRaw);

  const rl = await enforceRateLimit(
    opts.redis,
    `ratelimit:password-reset:ip:${opts.ip}`,
    RateLimitConfig.passwordResetIp,
  );
  if (!rl.allowed) {
    throw new AuthError(
      AuthResponses.errors.RATE_LIMITED.code,
      RateLimitConfig.passwordResetIp.message,
      AuthResponses.errors.RATE_LIMITED.status,
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const pending = user
    ? await prisma.passwordResetToken.findFirst({
        where: { userId: user.id, consumedAt: null },
        orderBy: { createdAt: "desc" },
      })
    : null;

  const gate = evaluatePasswordResetRequest({
    user: user
      ? {
          emailVerifiedAt: user.emailVerifiedAt,
          passwordHash: user.passwordHash,
          bannedAt: user.bannedAt,
          passwordChangedAt: user.passwordChangedAt,
        }
      : null,
    pendingTokenCreatedAt: pending?.createdAt ?? null,
    pendingSeconds: RateLimitConfig.passwordResetPendingSeconds,
    completedSeconds: RateLimitConfig.passwordResetCompletedSeconds,
  });
  if (!gate.allowed) {
    throwPasswordResetDenied(gate.reason);
  }
  if (!user) {
    throwPasswordResetDenied("EMAIL_NOT_FOUND");
  }

  const token = randomToken();
  const tokenHash = hashSecret(appSecret(), token);
  const created = await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    return tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + getPasswordResetTokenTtlMs(RateLimitConfig.passwordResetTokenTtlSeconds)),
        ip: opts.ip,
      },
    });
  });

  try {
    await opts.mailer.sendPasswordResetEmail(email, token);
  } catch (err) {
    const raw = err instanceof Error ? err.message : "";
    console.error("password reset mail failed", raw);
    await prisma.passwordResetToken.update({
      where: { id: created.id },
      data: { consumedAt: new Date() },
    });
    throw new AuthError(
      AuthResponses.errors.EMAIL_UNAVAILABLE.code,
      AuthResponses.errors.EMAIL_UNAVAILABLE.message,
      AuthResponses.errors.EMAIL_UNAVAILABLE.status,
    );
  }

  return {
    message: AuthResponses.success.PASSWORD_RESET_SENT.message,
    email,
  };
}

/**
 * Validasi tautan reset (tidak consume token). Dipakai setelah klik email.
 */
export async function validatePasswordResetToken(tokenRaw: unknown): Promise<{ message: string }> {
  const token = parseResetTokenOrThrow(tokenRaw);
  await findLivePasswordResetToken(token);
  return { message: AuthResponses.success.PASSWORD_RESET_VALID.message };
}

/**
 * Konfirmasi password baru. Token sekali pakai. Mencabut seluruh sesi.
 */
export async function confirmPasswordReset(opts: {
  tokenRaw: unknown;
  passwordRaw: unknown;
  req?: {
    ip?: string;
    headers?: IncomingHttpHeaders;
  };
}): Promise<{ message: string }> {
  const passCheck = validatePassword(opts.passwordRaw);
  if (!passCheck.valid) {
    throw new AuthError(
      AuthResponses.errors.WEAK_PASSWORD.code,
      passCheck.message ?? AuthResponses.errors.WEAK_PASSWORD.message,
      AuthResponses.errors.WEAK_PASSWORD.status,
    );
  }

  const token = parseResetTokenOrThrow(opts.tokenRaw);
  const record = await findLivePasswordResetToken(token);
  const passwordHash = await hashPassword(opts.passwordRaw as string);
  const now = new Date();

  await prisma.$transaction([
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { consumedAt: now },
    }),
    prisma.passwordResetToken.updateMany({
      where: { userId: record.userId, consumedAt: null, id: { not: record.id } },
      data: { consumedAt: now },
    }),
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash, passwordChangedAt: now },
    }),
    prisma.session.deleteMany({ where: { userId: record.userId } }),
  ]);

  void recordUserActivity({
    userId: record.userId,
    action: "auth.password_reset_confirmed",
    req: opts.req,
  });

  return { message: AuthResponses.success.PASSWORD_RESET_SUCCESS.message };
}

/**
 * Ganti kata sandi oleh user terautentikasi (IDOR SAFE: identitas dari session.userId):
 * - Memverifikasi kata sandi lama (currentPassword)
 * - Memvalidasi format kata sandi baru (newPassword) min 8 karakter, 1 kapital, 1 digit
 * - Menyimpan hash kata sandi baru
 */
export async function changeUserPassword(opts: {
  userId: string;
  currentPasswordRaw: unknown;
  newPasswordRaw: unknown;
  req?: {
    ip?: string;
    headers?: IncomingHttpHeaders;
  };
}): Promise<{ message: string }> {
  if (typeof opts.currentPasswordRaw !== "string" || !opts.currentPasswordRaw) {
    throw new AuthError(
      AuthResponses.errors.INVALID_CREDENTIALS.code,
      "Kata sandi lama wajib diisi.",
      400,
    );
  }

  const passCheck = validatePassword(opts.newPasswordRaw);
  if (!passCheck.valid) {
    throw new AuthError(
      AuthResponses.errors.WEAK_PASSWORD.code,
      passCheck.message ?? AuthResponses.errors.WEAK_PASSWORD.message,
      AuthResponses.errors.WEAK_PASSWORD.status,
    );
  }

  const user = await prisma.user.findUnique({ where: { id: opts.userId } });
  if (!user) {
    throw new AuthError(
      AuthResponses.errors.UNAUTHENTICATED.code,
      AuthResponses.errors.UNAUTHENTICATED.message,
      401,
    );
  }

  if (user.authProvider === "google" || !user.passwordHash) {
    throw new AuthError(
      AuthResponses.errors.FORBIDDEN.code,
      "Akun Google tidak menggunakan kata sandi lokal.",
      400,
    );
  }

  const validCurrent = await verifyPassword(opts.currentPasswordRaw, user.passwordHash);
  if (!validCurrent) {
    throw new AuthError(
      AuthResponses.errors.INVALID_CREDENTIALS.code,
      "Kata sandi lama yang Anda masukkan salah.",
      400,
    );
  }

  const isSame = await verifyPassword(opts.newPasswordRaw as string, user.passwordHash);
  if (isSame) {
    throw new AuthError(
      AuthResponses.errors.WEAK_PASSWORD.code,
      "Kata sandi baru tidak boleh sama dengan kata sandi lama.",
      400,
    );
  }

  const newPasswordHash = await hashPassword(opts.newPasswordRaw as string);
  const now = new Date();

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newPasswordHash,
        passwordChangedAt: now,
      },
    }),
    prisma.session.deleteMany({
      where: { userId: user.id },
    }),
  ]);

  void invalidateUserSessions(user.id);

  void recordUserActivity({
    userId: user.id,
    action: "auth.password_changed",
    req: opts.req,
  });

  return { message: AuthResponses.success.PASSWORD_CHANGED.message };
}

/**
 * Maintenance routine to purge expired sessions, challenges, and tokens.
 * Can be run periodically via BullMQ worker or scheduled cron job.
 */
export async function purgeExpiredAuthRecords(now: Date = new Date()): Promise<{
  sessionsPurged: number;
  otpChallengesPurged: number;
  passwordResetTokensPurged: number;
  emailTokensPurged: number;
}> {
  const [sessions, otps, passwordTokens, emailTokens] = await prisma.$transaction([
    prisma.session.deleteMany({
      where: { expiresAt: { lt: now } },
    }),
    prisma.otpChallenge.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: now } }, { consumedAt: { not: null } }],
      },
    }),
    prisma.passwordResetToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: now } }, { consumedAt: { not: null } }],
      },
    }),
    prisma.emailVerificationToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: now } }, { consumedAt: { not: null } }],
      },
    }),
  ]);

  return {
    sessionsPurged: sessions.count,
    otpChallengesPurged: otps.count,
    passwordResetTokensPurged: passwordTokens.count,
    emailTokensPurged: emailTokens.count,
  };
}

export interface SubmitSupportRequestInput {
  category: SupportCategory;
  message: string;
  redis: IORedis;
  mailer: EmailPort;
  req?: {
    ip?: string;
    headers?: IncomingHttpHeaders;
  };
  user?: {
    id: string;
    email: string;
    displayName?: string | null;
  };
}

/**
 * Mengirimkan formulir permohonan bantuan/pengaduan pelanggan:
 * 1. Mengambil data akun pengirim dari DB/sesi (anti-IDOR & anti-spoofing).
 * 2. Memeriksa rate limit Redis (maksimal 5x dalam 30 menit).
 * 3. Mengirimkan email resmi melalui EmailPort (SMTP) ke kotak masuk dukungan.
 * 4. Mencatat jejak audit ke UserActivityLog secara non-blocking.
 */
export async function submitSupportRequest(
  userId: string,
  input: SubmitSupportRequestInput,
): Promise<{ message: string }> {
  let user = input.user;
  if (!user || user.id !== userId) {
    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, displayName: true },
    });
    if (!dbUser) {
      throw new AuthError(
        AuthResponses.errors.UNAUTHENTICATED.code,
        AuthResponses.errors.UNAUTHENTICATED.message,
        401,
      );
    }
    user = dbUser;
  }

  const rateLimitKey = `ratelimit:support:user:${userId}`;
  const rl = await enforceRateLimit(input.redis, rateLimitKey, RateLimitConfig.supportRequest);
  if (!rl.allowed) {
    throw new AuthError(
      AuthResponses.errors.RATE_LIMITED.code,
      RateLimitConfig.supportRequest.message,
      429,
    );
  }

  try {
    const sendFn = input.mailer.sendSupportEmail ?? input.mailer.sendSupportRequest;
    if (typeof sendFn !== "function") {
      throw new Error("EmailPort does not implement sendSupportEmail or sendSupportRequest");
    }
    await sendFn.call(input.mailer, {
      userId: user.id,
      userEmail: user.email,
      displayName: user.displayName,
      category: input.category,
      message: input.message,
      submittedAt: new Date(),
    });
  } catch (err) {
    console.error("[SupportRequest] SMTP delivery failed:", err);
    throw new AuthError(
      AuthResponses.errors.EMAIL_UNAVAILABLE.code,
      AuthResponses.errors.EMAIL_UNAVAILABLE.message,
      503,
    );
  }

  void recordUserActivity({
    userId: user.id,
    action: "SUPPORT_REQUEST_SENT",
    req: input.req,
    metadata: {
      category: input.category,
      messageLength: input.message.length,
    },
  });

  return { message: AuthResponses.success.SUPPORT_REQUEST_SENT.message };
}



