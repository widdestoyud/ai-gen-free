/** Pintu masuk aktivasi Spicy Mode; dikirim sebagai `spicyModeSource` (ADR 0019). */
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
