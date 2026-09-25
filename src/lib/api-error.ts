export function apiErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
    const code = (error as { code?: unknown }).code;
    if (code === "RATE_LIMITED") return "Too many requests. Wait a moment and try again.";
  }
  return fallback;
}
