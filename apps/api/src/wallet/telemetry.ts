/**
 * Stub telemetri order wallet. Modul asli tidak ada di `main` maupun riwayat git;
 * ruling di progress.md. Mengganti dengan implementasi nyata tanpa mengubah pemanggil.
 */
export function recordOrderTelemetry(_entry: Record<string, unknown>): void {}

export function extractTxId(opts: { headers: Record<string, unknown> }): string | undefined {
  const value = opts.headers["x-transaction-id"];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
