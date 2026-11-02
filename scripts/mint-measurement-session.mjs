#!/usr/bin/env node
/**
 * Mint a fresh Supabase session for the performance-measurement test user and
 * write it as a Netscape cookie jar.
 *
 * WHY A JAR AND NOT A HEADER
 * The cookie value contains `;` and spaces. Passing it as `-H "Cookie: ..."`
 * through a shell mangles it into separate argv entries (observed: the request
 * went out with the cookie split in half). curl's `-b <file>` avoids argv
 * entirely, so the credential never appears in a process listing.
 *
 * WHY GENERATE_LINK
 * The test account has no known password. `generateLink` + `/verify` returns a
 * real session without one. Nothing here bypasses a check the app itself
 * performs: the resulting cookie is an ordinary user session, and the route is
 * still guarded by the same auth + RLS the product enforces.
 *
 * The service-role key is read from the environment and never written to disk.
 *
 * Usage: node scripts/mint-measurement-session.mjs --user-id <uuid> --out <jar>
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const argv = process.argv.slice(2);
const arg = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : argv[i + 1];
};
const userId = arg("user-id");
const out = resolve(arg("out", ".meas-cookie-jar.txt"));

// Load .env.local files without printing anything from them.
function loadEnv(file) {
  if (!existsSync(file)) return {};
  const env = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !m[2].startsWith("#")) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}
const env = {
  ...loadEnv("apps/admin/.env.local"),
  ...loadEnv(".env.local"),
  ...process.env,
};

const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !SERVICE) {
  console.error("missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}
const authHeaders = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };

// 1. email for the user id
const ures = await fetch(`${URL_}/auth/v1/admin/users/${encodeURIComponent(userId)}`, { headers: authHeaders });
if (!ures.ok) {
  console.error(`admin/users lookup failed: ${ures.status} ${(await ures.text()).slice(0, 200)}`);
  process.exit(1);
}
const email = (await ures.json())?.email;
if (!email) {
  console.error("no email on that user");
  process.exit(1);
}
console.log(`user ${userId} -> ${email}`);

// 2. mint a one-time link and verify it for a session
const lres = await fetch(`${URL_}/auth/v1/admin/generate_link`, {
  method: "POST",
  headers: { ...authHeaders, "Content-Type": "application/json" },
  body: JSON.stringify({ type: "magiclink", email }),
});
if (!lres.ok) {
  console.error(`generate_link failed: ${lres.status} ${(await lres.text()).slice(0, 200)}`);
  process.exit(1);
}
// POST, not GET. `GET /verify?token=...&type=magiclink` 302s to the app's
// redirect_to with the tokens in the fragment, so a normal fetch follows it and
// hands back the app's HTML — which is not JSON and not a session. The POST
// form with `token_hash` returns the session object directly.
const raw = await lres.json();
// The token lives at the top level in current GoTrue and under `properties` in
// older builds, so accept either rather than pinning one shape.
const link = { ...(raw?.properties ?? {}), ...raw };
if (!link.hashed_token) {
  console.error(`generate_link returned no hashed_token (keys: ${Object.keys(raw ?? {}).join(",")})`);
  process.exit(1);
}
const vres = await fetch(`${URL_}/auth/v1/verify`, {
  method: "POST",
  redirect: "manual",
  headers: { ...authHeaders, "Content-Type": "application/json" },
  // Only these two fields: GoTrue rejects the body with
  // "Only the token_hash and type should be provided" if `email` is included.
  body: JSON.stringify({ type: "magiclink", token_hash: link.hashed_token }),
});
if (!vres.ok) {
  console.error(`verify failed: ${vres.status} ${(await vres.text()).slice(0, 200)}`);
  process.exit(1);
}
const sess = await vres.json();
const access = sess?.access_token;
const refresh = sess?.refresh_token;
if (!access || !refresh) {
  console.error("verify returned no tokens");
  process.exit(1);
}
console.log(`session minted, expires_in=${sess.expires_in}s`);

// 3. Rebuild the cookie exactly as @supabase/ssr writes it.
//
//    The value is `base64-` + base64url(JSON(session)) — the literal `base64-`
//    prefix is the format marker, and omitting it is why an otherwise perfectly
//    valid token produced a silent redirect to /login: decodeSession() failed,
//    the app saw no session, and the token itself was never even tested.
//    The access_token is a JWT and must NOT be decoded; the session object is
//    what gets encoded. Over 4 KB @supabase/ssr splits it into `<name>-0`,
//    `<name>-1`, … and the app reassembles the chunks in order, so both cases
//    have to be emitted correctly.
const expiresIn = Number(sess.expires_in || 3600);
const session = {
  access_token: access,
  token_type: "bearer",
  expires_in: expiresIn,
  expires_at: Math.floor(Date.now() / 1000) + expiresIn,
  refresh_token: refresh,
  user: sess.user,
};
const encoded = Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
const value = `base64-${encoded}`;

const host = new URL(URL_).hostname.split(".")[0]; // e.g. "abc.supabase.co" -> "abc"
const name = `sb-${host}-auth-token`;
const CHUNK = 3180; // @supabase/ssr's per-cookie ceiling, well under the 4 KB limit
const parts = [];
for (let i = 0; i * CHUNK < value.length; i++) parts.push({ name: parts.length ? `${name}-${i}` : name, val: value.slice(i * CHUNK, (i + 1) * CHUNK) });

writeFileSync(
  out,
  [
    "# Netscape HTTP Cookie File",
    "",
    ...parts.map((p) => `.vercel.app\tTRUE\t/\tFALSE\t0\t${p.name}\t${p.val}`),
    "",
  ].join("\n"),
  "utf8"
);
console.log(`wrote ${out} (${parts.length} cookie${parts.length === 1 ? "" : "s"}, ${value.length} chars encoded)`);
