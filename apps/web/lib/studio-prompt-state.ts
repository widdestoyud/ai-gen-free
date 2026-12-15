export function shouldClearStudioInputs(status: string | undefined): boolean {
  return status === "succeeded";
}
