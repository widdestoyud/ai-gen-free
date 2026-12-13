/** Pintu masuk aktivasi Spicy Mode yang dicatat di activity log (ADR 0019). */
export const SPICY_SOURCES = ["error_cta", "studio_pill", "profile"] as const;
export type SpicySource = (typeof SPICY_SOURCES)[number];

/** Nilai tak dikenal diabaikan (undefined) — tidak pernah membuat request gagal. */
export function parseSpicySource(value: unknown): SpicySource | undefined {
  return typeof value === "string" && (SPICY_SOURCES as readonly string[]).includes(value)
    ? (value as SpicySource)
    : undefined;
}

/** Metadata `profile.updated`; `spicyModeSource` hanya bila `spicyModeEnabled` ikut berubah dan sumbernya valid. */
export function profileActivityMetadata(
  updatedFields: string[],
  spicySource: unknown,
): { updatedFields: string[]; spicyModeSource?: SpicySource } {
  const source = updatedFields.includes("spicyModeEnabled") ? parseSpicySource(spicySource) : undefined;
  return source ? { updatedFields, spicyModeSource: source } : { updatedFields };
}
