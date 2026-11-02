import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { resetJwksCache, verifyAccessTokenSubject } from "./jwt-verify";

/**
 * These tests pin the property that closes DEBT-024: a token whose signature
 * does not verify against the project JWKS must NOT yield a subject. The
 * middleware falls back to the IP bucket in that case, so a forged cookie can
 * no longer choose its own user-scoped rate-limit bucket.
 *
 * A real ES256 keypair is generated here and exported as a JWK, so the happy
 * path exercises the actual Web Crypto verification rather than a mock.
 */

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlJson(value: unknown): string {
  return b64url(enc.encode(JSON.stringify(value)));
}

async function makeKeyPair() {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );
  const publicJwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey & {
    kid?: string;
  };
  return { pair, publicJwk };
}

async function signToken(
  pair: CryptoKeyPair,
  kid: string,
  payload: Record<string, unknown>
): Promise<string> {
  const header = b64urlJson({ alg: "ES256", typ: "JWT", kid });
  const body = b64urlJson(payload);
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    pair.privateKey,
    enc.encode(`${header}.${body}`)
  );
  return `${header}.${body}.${b64url(new Uint8Array(signature))}`;
}

const KID = "test-key-1";
let keyPair: CryptoKeyPair;
let jwksPayload: { keys: unknown[] };

function mockJwks(keys: unknown[]) {
  jwksPayload = { keys };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(jwksPayload), { status: 200 }))
  );
}

beforeEach(async () => {
  resetJwksCache();
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
  const made = await makeKeyPair();
  keyPair = made.pair;
  mockJwks([{ ...made.publicJwk, kid: KID, alg: "ES256", use: "sig", key_ops: ["verify"] }]);
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetJwksCache();
});

describe("verifyAccessTokenSubject", () => {
  it("returns the subject for a correctly signed, unexpired token", async () => {
    const token = await signToken(keyPair, KID, {
      sub: "2b1f0d6e-0f1a-4c3b-9d2e-7a5c8f4b1e23",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    await expect(verifyAccessTokenSubject(token)).resolves.toBe(
      "2b1f0d6e-0f1a-4c3b-9d2e-7a5c8f4b1e23"
    );
  });

  it("rejects a token whose payload was edited after signing (the DEBT-024 attack)", async () => {
    const token = await signToken(keyPair, KID, {
      sub: "victim-account",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const [header, , signature] = token.split(".");
    const forgedPayload = b64urlJson({
      sub: "attacker-chosen-bucket",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    await expect(
      verifyAccessTokenSubject(`${header}.${forgedPayload}.${signature}`)
    ).resolves.toBeNull();
  });

  it("rejects an unsigned token that merely claims a subject", async () => {
    const header = b64urlJson({ alg: "ES256", typ: "JWT", kid: KID });
    const body = b64urlJson({ sub: "no-signature", exp: Math.floor(Date.now() / 1000) + 3600 });
    await expect(verifyAccessTokenSubject(`${header}.${body}.`)).resolves.toBeNull();
  });

  it("rejects a token signed by a different key", async () => {
    const other = await makeKeyPair();
    const token = await signToken(other.pair, KID, {
      sub: "other-key",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    await expect(verifyAccessTokenSubject(token)).resolves.toBeNull();
  });

  it("rejects an unknown kid instead of accepting any key", async () => {
    const token = await signToken(keyPair, "not-in-jwks", {
      sub: "unknown-kid",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    await expect(verifyAccessTokenSubject(token)).resolves.toBeNull();
  });

  it("rejects a signed but expired token", async () => {
    const token = await signToken(keyPair, KID, {
      sub: "expired",
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    await expect(verifyAccessTokenSubject(token)).resolves.toBeNull();
  });

  it("fails closed when the JWKS endpoint is unavailable", async () => {
    resetJwksCache();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      })
    );
    const token = await signToken(keyPair, KID, {
      sub: "jwks-down",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    await expect(verifyAccessTokenSubject(token)).resolves.toBeNull();
  });

  it("rejects malformed tokens without throwing", async () => {
    await expect(verifyAccessTokenSubject("")).resolves.toBeNull();
    await expect(verifyAccessTokenSubject("not.a.jwt")).resolves.toBeNull();
    await expect(verifyAccessTokenSubject("a.b")).resolves.toBeNull();
  });

  it("ignores a non-ES256 alg header", async () => {
    const header = b64urlJson({ alg: "HS256", typ: "JWT", kid: KID });
    const body = b64urlJson({ sub: "hs256", exp: Math.floor(Date.now() / 1000) + 3600 });
    await expect(verifyAccessTokenSubject(`${header}.${body}.c2ln`)).resolves.toBeNull();
  });
});
