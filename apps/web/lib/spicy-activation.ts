/** Pintu masuk aktivasi Spicy Mode; dikirim sebagai `spicyModeSource` (ADR 0020). */
export type SpicySource = "error_cta" | "studio_pill" | "profile";

export type SpicyProfileState = {
  dateOfBirth: string | null;
  spicyModeAcceptedAt: string | null;
  spicyModeEnabled: boolean;
};

export type SpicyActivationStep = "already_enabled" | "redirect_profile" | "open_consent" | "enable_direct";

const POLICY_ERROR_CODES = new Set(["W002", "PROVIDER_POLICY"]);

/** Langkah aktivasi yang sama untuk Profil, CTA error, dan pill terkunci. Validasi usia tetap di API. */
export function resolveSpicyActivationStep(p: SpicyProfileState): SpicyActivationStep {
  if (p.spicyModeEnabled) return "already_enabled";
  if (p.spicyModeAcceptedAt) return "enable_direct";
  if (!p.dateOfBirth) return "redirect_profile";
  return "open_consent";
}

/** CTA Spicy hanya untuk penolakan moderasi pada model non-spicy. */
export function shouldOfferSpicyCta(input: { errorCode: string | null | undefined; modelIsSpicy: boolean }): boolean {
  if (input.modelIsSpicy || !input.errorCode) return false;
  return POLICY_ERROR_CODES.has(input.errorCode);
}

/** Apakah job memakai model spicy: katalog > ID opaque (`*-spicy`) > filter studio saat ini. */
export function isJobModelSpicy(
  modelId: string | null | undefined,
  catalog: ReadonlyArray<{ modelId: string; isSpicy?: boolean }>,
  fallback: boolean,
): boolean {
  if (!modelId) return fallback;
  const entry = catalog.find((m) => m.modelId === modelId);
  if (entry && typeof entry.isSpicy === "boolean") return entry.isSpicy;
  return /(^|-)spicy($|-)/.test(modelId);
}

/** Filter studio yang berlaku: tanpa Spicy Mode aktif, filter tersimpan "spicy" tidak boleh dipakai (mencegah A031). */
export function effectiveSpicyFilter(filter: "normal" | "spicy", spicyModeEnabled: boolean): "normal" | "spicy" {
  return spicyModeEnabled ? filter : "normal";
}

type ProfileFetchResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; message?: string };

/** Respons profil tanpa `user` dilempar — fetchQuery yang gagal tidak menimpa cache `customerProfile` bersama. */
export function profileResponseOrThrow<T extends { user?: unknown }>(res: ProfileFetchResult<T>): T {
  if (!res.ok) throw new Error(res.message || "Gagal memuat profil.");
  if (!res.data?.user) throw new Error("Gagal memuat profil.");
  return res.data;
}
