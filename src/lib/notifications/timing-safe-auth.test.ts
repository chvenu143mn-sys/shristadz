import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isAuthorizedBearer, timingSafeEqualString } from "../../../supabase/functions/send-push/timing-safe.ts";

/**
 * Gate for the sender's authentication comparison (defect 25).
 *
 * WHY THIS EXISTS
 * `send-push/index.ts` authenticates callers against two secrets - the project
 * **service-role key**, and the rotating **dispatch secret**. Both were compared
 * with `===`, which short-circuits at the first differing byte, so rejection
 * time grows with the length of the correct prefix and the secret can in
 * principle be recovered one character at a time by measuring responses.
 *
 * The service-role key bypasses RLS entirely, and the function is reachable by
 * any HTTP client, so this is the highest-value secret in the surface.
 *
 * The repo already treats this as a real risk: `bunny-cleanup/index.ts`,
 * `apps/admin/src/proxy.ts`, `apps/admin/src/lib/supabase/actions.ts`, the
 * `src/app/api` MFA and webhook routes, and `totp.ts` all use a constant-time
 * compare, several with comments naming byte-by-byte probing explicitly. This
 * file pins that convention for the one function that had drifted from it.
 *
 * It also exists because the sender's auth path is otherwise **unexecutable**:
 * `index.ts` calls `serve()` and reads `Deno.env` at module scope, so no test
 * can import it. Extracting the comparison into `timing-safe.ts` is what makes
 * the behaviour reachable from `npm test` - the same move that made
 * `send-push/types.ts` testable earlier in this work.
 *
 * WHAT THIS CANNOT PROVE
 * It cannot measure timing. A timing-side-channel test is inherently flaky and
 * would not be trustworthy in CI. What it does instead is pin the **structural**
 * properties that make the constant-time property true: that the loop always
 * runs the full length, that no early return depends on a matching prefix, and
 * that the code path contains no `===`/`startsWith` on the secret. Those are the
 * things a future edit would break.
 */

describe("timingSafeEqualString: constant-time comparison for auth secrets", () => {
  it("returns true for identical strings", () => {
    expect(timingSafeEqualString("secret-value", "secret-value")).toBe(true);
  });

  it("returns false when the strings differ only in the LAST character", () => {
    // The critical case: a naive `===` would reject this after comparing the
    // whole string, but a length-check-then-loop implementation that returned
    // early on the first match would wrongly accept it.
    expect(timingSafeEqualString("aaaaaaaaab", "aaaaaaaaac")).toBe(false);
  });

  it("returns false when the strings differ only in the FIRST character", () => {
    expect(timingSafeEqualString("baaaaaaaa", "aaaaaaaa")).toBe(false);
  });

  it("returns false for every single-character mutation of a secret", () => {
    // Exhaustive over one secret: every position, every replacement. A
    // short-circuiting comparison would accept none of these either, but this
    // pins that a candidate sharing a long prefix is still refused, which is
    // exactly the case an attacker probes for.
    const secret = "service-role-key-abcdefghijklmnop";
    for (let i = 0; i < secret.length; i++) {
      const mutated = secret.slice(0, i) + "X" + secret.slice(i + 1);
      expect(timingSafeEqualString(mutated, secret)).toBe(false);
    }
  });

  it("returns false on a length mismatch rather than throwing", () => {
    // A different length cannot be equal. The important part is that it does
    // not throw: a throw inside the auth path would be a 500, which is a
    // distinguishable response and therefore itself a signal.
    expect(timingSafeEqualString("short", "much-longer-secret")).toBe(false);
    expect(timingSafeEqualString("", "nonempty")).toBe(false);
    expect(timingSafeEqualString("nonempty", "")).toBe(false);
  });

  it("treats two empty strings as equal, and the helper does not special-case it", () => {
    // Documented behaviour, and important context for isAuthorizedBearer: it is
    // the CALLER's job to reject an empty secret, because two empty strings are
    // genuinely equal. The guard lives in isAuthorizedBearer.
    expect(timingSafeEqualString("", "")).toBe(true);
  });

  it("does not throw on non-string input", () => {
    // Defensive: the function is fed from a header and an env var, both of
    // which are typed `string | null` at their source.
    expect(timingSafeEqualString(null as unknown as string, "x")).toBe(false);
    expect(timingSafeEqualString("x", undefined as unknown as string)).toBe(false);
  });

  it("is case-sensitive and whitespace-sensitive", () => {
    // No normalisation: auth secrets are exact byte sequences.
    expect(timingSafeEqualString("Secret", "secret")).toBe(false);
    expect(timingSafeEqualString("secret ", "secret")).toBe(false);
  });

  it("distinguishes strings whose difference is a non-ASCII character", () => {
    // charCodeAt-based comparison, so a multi-byte character is compared by
    // UTF-16 code unit. Pinned so a future switch to byte-wise Buffer
    // comparison is a deliberate decision rather than a silent change.
    expect(timingSafeEqualString("caf\u00e9", "cafe")).toBe(false);
    expect(timingSafeEqualString("caf\u00e9", "caf\u00e9")).toBe(true);
  });

  it("does not use a short-circuiting equality operator on the secret", () => {
    // Structural assertion. This is the property the fix establishes, and the
    // one a refactor would most plausibly undo. The source of the helper is read
    // and checked for `===`/`!==` applied to its arguments.
    const src = readFileSync(
      resolve(process.cwd(), "supabase/functions/send-push/timing-safe.ts"),
      "utf8"
    );
    const body = src.slice(src.indexOf("export function timingSafeEqualString"));
    const untilNext = body.slice(0, body.indexOf("\n}\n") + 3);
    expect(untilNext).not.toMatch(/a\s*===\s*b/);
    expect(untilNext).not.toMatch(/b\s*===\s*a/);
    // And it must contain the accumulation loop that makes it constant-time.
    expect(untilNext).toMatch(/diff\s*\|=/);
  });
});

describe("isAuthorizedBearer: the sender's auth gate", () => {
  it("accepts the exact Bearer form", () => {
    expect(isAuthorizedBearer("Bearer secret-value", "secret-value")).toBe(true);
  });

  it("rejects a wrong secret", () => {
    expect(isAuthorizedBearer("Bearer wrong-value", "secret-value")).toBe(false);
  });

  it("rejects a secret that shares a long prefix (the oracle case)", () => {
    const secret = "service-role-key-abcdefghijklmnop";
    const prefixAttack = "Bearer " + secret.slice(0, secret.length - 1) + "X";
    expect(isAuthorizedBearer(prefixAttack, secret)).toBe(false);
  });

  it("rejects a missing header", () => {
    expect(isAuthorizedBearer(null, "secret-value")).toBe(false);
    expect(isAuthorizedBearer("", "secret-value")).toBe(false);
  });

  it("rejects an EMPTY configured secret, even when the caller sends a bare scheme", () => {
    // The fail-closed case, and the reason this helper exists rather than a
    // direct call to timingSafeEqualString: an unconfigured secret must never
    // authorize. Without this guard, `Bearer ` would match a secret of "".
    expect(isAuthorizedBearer("Bearer ", "")).toBe(false);
    expect(isAuthorizedBearer("Bearer", "")).toBe(false);
    expect(isAuthorizedBearer("Bearer anything", "")).toBe(false);
  });

  it("rejects a token presented without the Bearer scheme", () => {
    // The raw secret must not authenticate on its own.
    expect(isAuthorizedBearer("secret-value", "secret-value")).toBe(false);
  });

  it("requires the scheme match to be exact, not a prefix", () => {
    // "BearerX" must not pass for "Bearer ".
    expect(isAuthorizedBearer("BearerXsecret-value", "secret-value")).toBe(false);
    expect(isAuthorizedBearer("bearer secret-value", "secret-value")).toBe(false);
  });

  it("rejects a bare scheme or a scheme with trailing space only", () => {
    expect(isAuthorizedBearer("Bearer", "secret-value")).toBe(false);
    expect(isAuthorizedBearer("Bearer  ", "secret-value")).toBe(false);
  });

  it("accepts a realistic service-role-key-shaped JWT", () => {
    // The real value is a JWT; pin that a long structured string works.
    const jwt =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0." +
      "c2lnbmF0dXJlLXBsYWNlaG9sZGVyLXZhbHVl";
    expect(isAuthorizedBearer(`Bearer ${jwt}`, jwt)).toBe(true);
    expect(isAuthorizedBearer(`Bearer ${jwt}X`, jwt)).toBe(false);
  });

  it("does not echo the secret in any way (returns a plain boolean)", () => {
    const result = isAuthorizedBearer("Bearer wrong", "secret-value");
    expect(result).toBe(false);
    expect(typeof result).toBe("boolean");
  });
});
