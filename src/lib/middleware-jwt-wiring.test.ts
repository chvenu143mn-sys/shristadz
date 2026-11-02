import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Middleware wiring guard for DEBT-024.
 *
 * `src/lib/jwt-verify.ts` is unit tested on its own, but the bug being fixed was
 * never *in* the verifier - it was that the middleware dimensioned a `user`
 * bucket from `sessionClaims()?.userId`, an unverified JWT payload. A future
 * refactor could restore that line and every unit test would still pass, since
 * the verifier would remain correct and simply go unused.
 *
 * So this pins the wiring, in the same spirit as the DEBT-003 fork test: scan
 * the real source and assert the bucket dimension is the verified subject.
 */
const MIDDLEWARE = resolve(process.cwd(), "src", "middleware.ts");

function readMiddleware(): string {
  // Fail loudly rather than vacuously if the path convention ever changes.
  expect(
    existsSync(MIDDLEWARE),
    `expected middleware at ${MIDDLEWARE} (resolved from ${process.cwd()})`
  ).toBe(true);
  return readFileSync(MIDDLEWARE, "utf8");
}

/** The route-limit IIFE body, where the bucket is chosen. */
function routeLimitBlock(source: string): string {
  const start = source.indexOf("const routeLimitP = (async () => {");
  expect(start, "could not find the route-limit consume block in src/middleware.ts").toBeGreaterThan(
    -1
  );
  const end = source.indexOf("})().catch(", start);
  expect(end, "could not find the end of the route-limit consume block").toBeGreaterThan(start);
  return source.slice(start, end);
}

describe("main-app rate-limit bucket uses a verified subject (DEBT-024)", () => {
  it("imports the verifier", () => {
    expect(readMiddleware()).toMatch(
      /import\s*\{\s*verifyAccessTokenSubject\s*\}\s*from\s*"@\/lib\/jwt-verify"/
    );
  });

  it("verifies the access token before using it as the bucket dimension", () => {
    const block = routeLimitBlock(readMiddleware());
    expect(block).toContain("verifyAccessTokenSubject(claims.accessToken)");
    expect(block).toMatch(/await\s+verifyAccessTokenSubject\(/);
  });

  it("never passes the unverified claim into the bucket key", () => {
    const block = routeLimitBlock(readMiddleware());
    // The original defect, written out: a `userId` taken straight off the
    // decoded cookie and handed to the bucket builder.
    expect(block).not.toMatch(/userId:\s*claims\??\.userId/);
    expect(block).not.toMatch(/userId:\s*claims\.userId/);
    // The bucket builder must receive the verified value, not the raw claim.
    expect(block).toMatch(/userId,/);
  });

  it("degrades to the IP bucket rather than to no limit", () => {
    // A null subject must fall through to `anon:{ip}` inside mainBucketKey, so
    // an unverifiable token can never escape counting entirely.
    const enforce = readFileSync(
      resolve(process.cwd(), "src", "lib", "main-rate-limit-enforce.ts"),
      "utf8"
    );
    expect(enforce).toMatch(/identity\.userId\s*\?\?\s*`anon:\$\{identity\.ip\}`/);
  });

  it("skips verification for scopes that never read the subject", () => {
    // `ip`/`global` policies must not pay for (or depend on) token verification.
    expect(routeLimitBlock(readMiddleware())).toMatch(
      /policy\.scope\s*===\s*"user"\s*\|\|\s*policy\.scope\s*===\s*"admin"/
    );
  });
});
