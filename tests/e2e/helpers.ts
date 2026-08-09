import type { Page } from "@playwright/test";

const SUPABASE_HOST = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host
  : "placeholder.supabase.co";

export function buildMockJwt(overrides: Record<string, unknown> = {}): string {
  const enc = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");
  const header = enc({ alg: "HS256", typ: "JWT" });
  const payload = enc({
    aud: "authenticated",
    role: "authenticated",
    exp: 1999999999,
    iat: Math.floor(Date.now() / 1000),
    sub: "test-user-id",
    email: "tester@getnayi.com",
    ...overrides,
  });
  return `${header}.${payload}.mock-signature`;
}

/**
 * Injects a fake Supabase session into localStorage so browser-side auth reads a signed-in user.
 * Server-side (SSR) auth is unaffected — it still sees a real guest, so the feed/video pages keep
 * their server-rendered guest state. Only use for client-side-only flows.
 */
export async function mockSupabaseSession(page: Page, overrides: Record<string, unknown> = {}) {
  const token = buildMockJwt(overrides);
  await page.addInitScript(
    ({ host, token }) => {
      const session = {
        access_token: token,
        token_type: "bearer",
        expires_in: 3600,
        expires_at: 1999999999,
        refresh_token: "mock-refresh-token",
        user: {
          id: "test-user-id",
          email: "tester@getnayi.com",
          user_metadata: { username: "tester" },
        },
      };
      localStorage.setItem(`sb-${host}-auth-token`, JSON.stringify(session));
      localStorage.setItem("sb-placeholder.supabase.co-auth-token", JSON.stringify(session));
    },
    { host: SUPABASE_HOST, token }
  );
}
