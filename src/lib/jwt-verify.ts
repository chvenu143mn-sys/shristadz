/**
 * Offline verification of a Supabase access token against the project's JWKS.
 *
 * WHY THIS EXISTS
 * `sessionClaims()` in `src/middleware.ts` base64-decodes the JWT payload and
 * reads `sub` with no signature check. That is deliberate for the MFA gate,
 * which only needs to know *which* account a ticket must belong to. It is NOT
 * safe as a rate-limit bucket dimension: an attacker could otherwise mint a
 * cookie claiming an arbitrary `sub` and rotate away from the `anon:{ip}`
 * bucket on a user-scoped route.
 *
 * This project signs auth tokens asymmetrically (ES256 / P-256 - see
 * `/auth/v1/.well-known/jwks.json`), so the public key is enough to verify a
 * token offline. No shared secret is needed, which keeps the security posture
 * in the `src/middleware.ts` SEC-016 note intact: middleware never holds a
 * signing key. (This is the "offline option" that DEBT-024 recorded as blocked
 * on a `SUPABASE_JWT_SECRET` - that blocker does not apply to a JWKS.)
 *
 * FAIL CLOSED: any error - unreachable JWKS, unknown `kid`, bad signature,
 * expiry - returns null. The caller then falls back to the IP-scoped counter,
 * which is exactly where a guest lands, so an outage can never *widen* a limit.
 *
 * Cost: one JWKS fetch per instance per TTL; the signature check itself is
 * sub-millisecond Web Crypto. Nothing GoTrue-side is called per request.
 */

export type Jwk = {
  kid?: string;
  kty?: string;
  crv?: string;
  x?: string;
  y?: string;
  alg?: string;
  use?: string;
};

const JWKS_TTL_MS = 10 * 60_000;
// A failed read is cached briefly so one outage does not tax every request.
const JWKS_FAIL_TTL_MS = 60_000;
const JWKS_TIMEOUT_MS = 2_500;

let jwksCache: { keys: Jwk[]; at: number } | null = null;

// The explicit ArrayBuffer type argument matters: a bare `: Uint8Array` widens
// to Uint8Array<ArrayBufferLike>, which TS 5.7+ refuses to pass where Web Crypto
// wants an ArrayBufferView<ArrayBuffer> (SharedArrayBuffer is not accepted).
function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function decodeJsonSegment(segment: string): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(base64UrlToBytes(segment)));
  } catch {
    return null;
  }
}

async function loadJwks(): Promise<Jwk[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return [];

  const now = Date.now();
  if (jwksCache) {
    const ttl = jwksCache.keys.length > 0 ? JWKS_TTL_MS : JWKS_FAIL_TTL_MS;
    if (now - jwksCache.at < ttl) return jwksCache.keys;
  }

  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/auth/v1/.well-known/jwks.json`, {
      cache: "no-store",
      signal: AbortSignal.timeout(JWKS_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`jwks responded ${res.status}`);
    const body = (await res.json()) as { keys?: unknown };
    const keys = Array.isArray(body?.keys) ? (body.keys as Jwk[]) : [];
    jwksCache = { keys, at: now };
    return keys;
  } catch {
    jwksCache = { keys: [], at: now };
    return [];
  }
}

/**
 * Returns the verified `sub` for an access token, or null if the token cannot
 * be trusted. Callers MUST NOT treat the returned value as authorization -
 * routes still re-verify with `supabase.auth.getUser()`. This only makes the
 * rate-limit bucket attribution trustworthy.
 */
export async function verifyAccessTokenSubject(accessToken: string): Promise<string | null> {
  const parts = accessToken.split(".");
  if (parts.length !== 3) return null;
  const [headerSegment, payloadSegment, signatureSegment] = parts as [string, string, string];

  const header = decodeJsonSegment(headerSegment) as { alg?: unknown; kid?: unknown } | null;
  if (!header || header.alg !== "ES256" || typeof header.kid !== "string") return null;

  const keys = await loadJwks();
  const jwk = keys.find(
    (key) => key.kid === header.kid && key.kty === "EC" && key.crv === "P-256"
  );
  if (!jwk || typeof jwk.x !== "string" || typeof jwk.y !== "string") return null;

  let signatureValid = false;
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, ext: true },
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    signatureValid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      base64UrlToBytes(signatureSegment),
      new TextEncoder().encode(`${headerSegment}.${payloadSegment}`)
    );
  } catch {
    return null;
  }
  if (!signatureValid) return null;

  // Signature is valid, so the payload can now be trusted - but still re-check
  // the claims: a correctly-signed token can legitimately be expired.
  const claims = decodeJsonSegment(payloadSegment) as { sub?: unknown; exp?: unknown } | null;
  if (!claims || typeof claims.sub !== "string" || claims.sub.length === 0) return null;
  if (typeof claims.exp === "number" && claims.exp * 1000 <= Date.now()) return null;

  return claims.sub;
}

/** Test-only: drop the cached JWKS between cases. */
export function resetJwksCache(): void {
  jwksCache = null;
}
