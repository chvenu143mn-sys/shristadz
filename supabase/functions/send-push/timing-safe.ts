/**
 * Constant-time string comparison for Edge Function authentication.
 *
 * WHY THIS EXISTS
 * `index.ts` authenticates its callers by comparing a bearer token against two
 * secrets: the project **service-role key**, and the rotating **dispatch
 * secret** in `app_setting` that the DB trigger and queue processor send. Both
 * were compared with `===` (defect 25).
 *
 * `===` on strings short-circuits at the first differing byte, so the time it
 * takes to reject a guess is proportional to the length of the correct prefix.
 * That turns "is this the service-role key?" into a byte-by-byte oracle for
 * anyone who can reach the function: an attacker who gets to measure responses
 * can recover the secret one character at a time instead of searching the whole
 * space. The secret here is the service-role key, which bypasses RLS entirely.
 *
 * This is not a theoretical concern for the repo, it is a deviation from it: a
 * sibling Edge Function (`bunny-cleanup/index.ts`) already compares its
 * `CLEANUP_SECRET` this way, with a comment naming exactly this risk, and the
 * same pattern appears in roughly ten other places (`apps/admin` proxy and
 * Actions, `src/app/api` routes, `totp.ts`). `send-push` was the outlier.
 *
 * The loop below is byte-wise and always runs to the end of the shorter string,
 * so the running time does not depend on how many leading characters matched.
 * It is deliberately duplicated rather than imported: the two Edge Functions
 * deploy as independent bundles with no shared module root, exactly like the
 * mirrors that `edge-mirror.test.ts` guards, and a shared file would have to be
 * copied anyway.
 */

/**
 * Compares two strings without revealing *where* they differ through timing.
 *
 * A length mismatch returns early. That is the same trade-off the sibling
 * implementation makes, and it leaks only the length of the secret, never its
 * content, because both sides' lengths are attacker-known or fixed. Treating it
 * as content would require padding to a fixed maximum, which adds complexity
 * for no security gain here: FCM/VAPID secrets are fixed-length in practice and
 * the length itself is not confidential.
 */
export function timingSafeEqualString(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Constant-time check of an `Authorization` header against a bare secret.
 *
 * Accepts only the exact `Bearer <secret>` shape. Returns false for a missing
 * header or an empty secret, so a caller cannot authenticate by sending
 * `Bearer ` when no secret is configured. The prefix comparison runs through the
 * same helper so the scheme check does not reintroduce a timing signal.
 */
export function isAuthorizedBearer(authHeader: string | null, secret: string): boolean {
  if (!authHeader || secret.length === 0) return false;
  return timingSafeEqualString(authHeader, `Bearer ${secret}`);
}
