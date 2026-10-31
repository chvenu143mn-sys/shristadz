/**
 * FCM HTTP v1 provider adapter.
 *
 * STATUS: implemented but DORMANT. No Firebase project exists and no service
 * account is configured, so this module is a no-op in production today. It is
 * written now so that enabling native push is a configuration change rather
 * than a code change.
 *
 * Design constraints (spec Part 7):
 *   - Server-side only. The service-account private key lives in Edge Function
 *     secrets (Deno.env), never in app_setting, never in the repo, never in a
 *     client bundle.
 *   - HTTP v1 only (the legacy server-key endpoint is retired by Google).
 *   - OAuth 2.0 access tokens are minted from the service account via a signed
 *     JWT and cached in module scope until shortly before expiry. No
 *     long-lived hardcoded token.
 *   - JWT signing uses WebCrypto (`crypto.subtle`) directly rather than the
 *     Firebase Admin SDK: admin-node depends on Node internals and gRPC that
 *     are not reliable in Deno, and `firebase-admin` pulls in a large dep tree
 *     for what is here a single RS256 signature.
 *
 * INERTNESS IS A HARD REQUIREMENT: if configuration is missing, every function
 * here returns a "not configured" result and never throws. A throw would
 * propagate into the notification path and break Web Push for every user,
 * which is a far worse outcome than native push not working.
 */

const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const TOKEN_SAFETY_WINDOW_MS = 60_000;

export interface FcmConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

export interface FcmDispatchResult {
  ok: boolean;
  status: number;
  /** Provider message id on success. */
  messageId?: string;
  /** Sanitised error text. Never contains a raw token. */
  error?: string;
  /** True when FCM never ran because configuration is absent. */
  notConfigured?: boolean;
}

interface CachedToken {
  token: string;
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;

/** Minimal shape of the Deno namespace this module uses. */
type DenoGlobal = { Deno?: { env?: { get(name: string): string | undefined } } };

function env(name: string): string {
  // `Deno.env` is read off `globalThis` rather than by referencing the `Deno`
  // global directly. This module is production-Edge-Function code, but it is
  // ALSO imported by the Node-based test runner (`fcm-adapter.test.ts`), and the
  // repo's `tsconfig.json` excludes `supabase/functions` and carries no Deno
  // ambient types — so a bare `Deno` identifier fails `npm run typecheck` with
  // TS2304 even though `deno check` accepts it happily. Going through
  // `globalThis` type-checks under both compilers with no ambient declaration to
  // keep in sync.
  //
  // Deno is the production runtime and this is the first branch that runs there,
  // so Edge Function behaviour is unchanged.
  const denoEnv = (globalThis as DenoGlobal).Deno?.env;
  if (denoEnv) {
    try {
      return denoEnv.get(name) ?? "";
    } catch {
      // --allow-env was not granted; fall through rather than throw.
    }
  }
  // The `process.env` fallback is what makes the configuration path reachable
  // from the Node test runner. Without it, `env()` returns "" for every name
  // under vitest, so `loadFcmConfig()` could only ever be exercised by a Deno
  // probe — which is how the APNs header defects went unnoticed: nothing in
  // `npm test` could see this module at all.
  try {
    return process.env?.[name] ?? "";
  } catch {
    return "";
  }
}

/**
 * Reads FCM configuration from the Edge Function environment.
 *
 * Accepts either a single JSON blob (`FCM_SERVICE_ACCOUNT_JSON`) or the three
 * discrete values. Returns null when anything required is missing — callers
 * treat null as "native push is off", not as an error.
 */
export function loadFcmConfig(): FcmConfig | null {
  const rawJson = env("FCM_SERVICE_ACCOUNT_JSON");
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          // Secrets pasted into an env var often carry literal "\n" sequences.
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch {
      // Fall through to the discrete-value path below.
    }
  }

  const projectId = env("FCM_PROJECT_ID");
  const clientEmail = env("FCM_CLIENT_EMAIL");
  const privateKey = env("FCM_PRIVATE_KEY");

  if (!projectId || !clientEmail || !privateKey) return null;
  return { projectId, clientEmail, privateKey: privateKey.replace(/\\n/g, "\n") };
}

export function isFcmConfigured(): boolean {
  return loadFcmConfig() !== null;
}

function base64Url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Converts a PEM PKCS#8 private key into the CryptoKey `crypto.subtle` needs.
 * Kept local so this adapter has no third-party import at all.
 */
async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const body = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

/**
 * Builds and signs the OAuth 2.0 JWT assertion. PURE with respect to the
 * network: no fetch, no cache. Split out from `getAccessToken` so the RS256
 * PEM->DER->CryptoKey path is reachable by a test without a live Google
 * service account - the signing was previously trapped behind the network call
 * and therefore never executed by anything.
 */
export async function buildJwtAssertion(
  config: Pick<FcmConfig, "clientEmail" | "privateKey">,
  nowSec: number
): Promise<string> {
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(
    JSON.stringify({
      iss: config.clientEmail,
      scope: FCM_SCOPE,
      aud: GOOGLE_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${claims}`;

  const key = await importPrivateKey(config.privateKey);
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(signingInput)
  );

  return `${signingInput}.${base64Url(new Uint8Array(signature))}`;
}

/**
 * Mints (or reuses) a short-lived OAuth 2.0 access token for FCM.
 * The token is cached in module scope, which survives across invocations of a
 * warm Edge Function instance.
 */
async function getAccessToken(config: FcmConfig): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + TOKEN_SAFETY_WINDOW_MS) {
    return cachedToken.token;
  }

  const assertion = await buildJwtAssertion(config, Math.floor(Date.now() / 1000));

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`fcm token exchange failed (${res.status}) ${text.slice(0, 200)}`);
  }

  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error("fcm token exchange returned no access_token");

  const ttlMs = (json.expires_in ?? 3600) * 1000;
  cachedToken = { token: json.access_token, expiresAt: Date.now() + ttlMs };
  return cachedToken.token;
}

export interface FcmMessageInput {
  token: string;
  title: string;
  body: string;
  /** Same-origin relative route, already validated by ./routes.ts. */
  route: string;
  notificationId: string;
  type: string;
  /** "high" wakes the device promptly; reserve for genuinely time-sensitive. */
  priority: "normal" | "high";
  collapseKey?: string;
  ttlSeconds: number;
  platform: "ANDROID" | "IOS";
}

/**
 * Builds the platform-appropriate FCM payload.
 *
 * NOTE ON DUPLICATE DISPLAY (spec Part 8): the `notification` block is
 * deliberately OMITTED. The native client renders the notification itself from
 * `data`, so the OS and the app can never both display it. This is why `data`
 * carries the title/body and the client must show a local notification.
 */
export function buildFcmPayload(input: FcmMessageInput): Record<string, unknown> {
  const data = {
    notificationId: input.notificationId,
    type: input.type,
    route: input.route,
    title: input.title,
    body: input.body,
    schemaVersion: "1",
  };

  const payload: Record<string, unknown> = {
    token: input.token,
    data,
    android: {
      priority: input.priority === "high" ? "high" : "normal",
      ttl: `${Math.max(input.ttlSeconds, 0)}s`,
      collapse_key: input.collapseKey,
    },
    apns: {
      headers: {
        // ALWAYS "5", and this is not a tuning choice.
        //
        // Because `notification` is omitted above, every payload this function
        // builds is data-only: the aps dictionary carries nothing but
        // content-available. Both Apple and Google forbid priority 10 for such a
        // push:
        //   Apple  - "It is an error to use this priority [10] for a push
        //            notification that contains only the content-available key."
        //   FCM    - "When sending payloads containing only data fields to iOS
        //            devices, only normal priority (apns-priority: 5) is allowed."
        // Sending 10 gets the message rejected with BadPriority, so the intent
        // behind `priority: "high"` is carried by `android.priority` instead,
        // which is a platform-independent field and has no such restriction.
        //
        // Consequence worth stating plainly: iOS does NOT permit a prompt
        // content-available push, so `high` cannot buy immediate delivery there.
        // The client renders the local notification; the OS throttles wake-ups.
        "apns-priority": "5",
        // Apple: required for watchOS 6+, strongly recommended elsewhere, and it
        // must agree with the payload. A content-available push with no alert is
        // a background push.
        "apns-push-type": "background",
        "apns-expiration": String(Math.floor(Date.now() / 1000) + Math.max(input.ttlSeconds, 0)),
      },
      payload: { aps: { "content-available": 1 } },
    },
  };

  return payload;
}

function sanitizeError(text: string): string {
  // Strip anything that looks like a device token so logs stay clean.
  return text.replace(/[A-Za-z0-9_-]{100,}/g, "[redacted]").slice(0, 300);
}

/**
 * Sends one message to one device via FCM HTTP v1.
 *
 * Never throws. Provider failures are returned as a result so the caller can
 * classify and retry without risking the surrounding delivery loop.
 */
export async function sendToDevice(input: FcmMessageInput): Promise<FcmDispatchResult> {
  const config = loadFcmConfig();
  if (!config) {
    return { ok: false, status: 0, notConfigured: true, error: "fcm_not_configured" };
  }

  let accessToken: string;
  try {
    accessToken = await getAccessToken(config);
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: sanitizeError(`auth: ${(err as Error)?.message ?? "unknown"}`),
    };
  }

  const url = `https://fcm.googleapis.com/v1/projects/${config.projectId}/messages:send`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message: buildFcmPayload(input) }),
    });

    if (res.ok) {
      const json = (await res.json().catch(() => ({}))) as { name?: string };
      return { ok: true, status: res.status, messageId: json.name };
    }

    const text = await res.text().catch(() => "");
    return { ok: false, status: res.status, error: sanitizeError(`${res.status} ${text}`) };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: sanitizeError(`network: ${(err as Error)?.message ?? "unknown"}`),
    };
  }
}

/**
 * Convenience wrapper used by the sender: dispatches to every active FCM
 * device for a user, returning per-device outcomes.
 *
 * Deliberately inert when FCM is not configured — it logs exactly once per
 * invocation and returns an empty array.
 */
export async function dispatchFcm(
  devices: Array<{ id: string; token: string; platform: "ANDROID" | "IOS" }>,
  base: Omit<FcmMessageInput, "token" | "platform">
): Promise<Array<{ id: string; result: FcmDispatchResult }>> {
  if (devices.length === 0) return [];

  if (!isFcmConfigured()) {
    console.log("[send-push] fcm not configured; skipping", devices.length, "native device(s)");
    return devices.map((d) => ({
      id: d.id,
      result: { ok: false, status: 0, notConfigured: true, error: "fcm_not_configured" },
    }));
  }

  const out: Array<{ id: string; result: FcmDispatchResult }> = [];
  for (const device of devices) {
    out.push({
      id: device.id,
      result: await sendToDevice({ ...base, token: device.token, platform: device.platform }),
    });
  }
  return out;
}

/** Test seam: clears the module-scope token cache. */
export function __resetTokenCache(): void {
  cachedToken = null;
}
