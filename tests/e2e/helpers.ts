import { join } from "path";
import type { BrowserContext, Page } from "@playwright/test";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { config as loadEnv } from "dotenv";

const SUPABASE_HOST = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host
  : "placeholder.supabase.co";

function base64url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

let lastCreatedUserId: string | null = null;

/**
 * Creates a disposable Supabase user via the service-role API, signs it in, and
 * installs the real session as a supabase-ssr cookie on the browser context.
 *
 * Unlike mockSupabaseSession (localStorage only), this gives SSR a verified user
 * too. The fresh user follows nobody, so /feed?tab=following renders an
 * empty SSR feed — which forces the client's personalized /api/feed refetch and
 * lets tests exercise the real client-side loading/error paths.
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env.local.
 */
export async function installSessionCookie(
  context: BrowserContext,
  email: string,
  password: string,
  baseUrl = "http://localhost:3000"
): Promise<void> {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("installSessionCookie requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }
  const admin = createServiceClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: signIn, error: signInError } = await admin.auth.signInWithPassword({ email, password });
  if (signInError || !signIn.session) throw new Error(`signIn failed: ${signInError?.message}`);

  const projectRef = new URL(url).hostname.split(".")[0];
  const cookieName = `sb-${projectRef}-auth-token`;
  const cookieValue = `base64-${base64url(JSON.stringify(signIn.session))}`;

  await context.addCookies([{ name: cookieName, value: cookieValue, url: baseUrl, sameSite: "Lax" }]);
}

export async function loginAsFreshUser(context: BrowserContext, baseUrl = "http://localhost:3000"): Promise<void> {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("loginAsFreshUser requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }

  const admin = createServiceClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const email = `e2e-feed-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@getnayi.test`;
  const password = `E2e-Pass-${Math.random().toString(36).slice(2, 14)}1`;

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`E2E createUser failed: ${error?.message}`);
  lastCreatedUserId = data.user.id;

  const { data: signIn, error: signInError } = await admin.auth.signInWithPassword({ email, password });
  if (signInError || !signIn.session) throw new Error(`E2E signIn failed: ${signInError?.message}`);

  const projectRef = new URL(url).hostname.split(".")[0];
  const cookieName = `sb-${projectRef}-auth-token`;
  const cookieValue = `base64-${base64url(JSON.stringify(signIn.session))}`;

  await context.addCookies([{ name: cookieName, value: cookieValue, url: baseUrl, sameSite: "Lax" }]);
}

export async function cleanupE2eUser(): Promise<void> {
  const userId = lastCreatedUserId;
  lastCreatedUserId = null;
  if (!userId) return;
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return;
  try {
    const admin = createServiceClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await admin.auth.admin.deleteUser(userId);
  } catch {}
}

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
