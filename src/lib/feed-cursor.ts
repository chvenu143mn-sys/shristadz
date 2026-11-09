import { createHmac } from "node:crypto";

/**
 * HMAC-signs feed pagination cursors so clients cannot forge arbitrary
 * (created_at, id) tuples. The cursor payload remains the same "ts|id"
 * shape the feed RPC consumes; signing adds an authenticity tag.
 *
 * When no secret is configured (FEED_CURSOR_SECRET unset) cursors pass
 * through unsigned — legacy behavior, preserved for environments that have
 * not provisioned the key.
 */

const SECRET = () => process.env.FEED_CURSOR_SECRET?.trim() || "";

function b64url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function digest(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function signFeedCursor(raw: string, key: string = SECRET()): string {
  if (!key) return raw;
  return `${b64url(raw)}.${digest(raw, key)}`;
}

export function verifyFeedCursor(signed: string, key: string = SECRET()): string | null {
  if (!key) {
    // Unsigned legacy mode: accept the raw value as-is.
    return signed.includes("|") ? signed : null;
  }
  const dot = signed.lastIndexOf(".");
  if (dot <= 0) return null;
  const payloadB64 = signed.slice(0, dot);
  const tag = signed.slice(dot + 1);
  const payload = Buffer.from(payloadB64, "base64url").toString("utf8");
  const expected = digest(payload, key);
  if (tag.length !== expected.length || !timingSafeEqualStr(tag, expected)) return null;
  return payload.includes("|") ? payload : null;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}
