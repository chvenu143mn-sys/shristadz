let current: string | null = null;

/** Latest solved Turnstile token, or null when absent/expired. Client-only. */
export function setTurnstileToken(token: string | null): void {
  current = token;
}

export function getTurnstileToken(): string | null {
  return current;
}
