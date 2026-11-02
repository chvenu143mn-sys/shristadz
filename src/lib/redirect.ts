/**
 * Shared open-redirect guard. A redirect value is safe only when it is a
 * same-origin path: starts with "/", is not protocol-relative ("//host"),
 * and contains no backslash (browsers normalize "/\evil.example" to an
 * external URL) and no userinfo "@" (defeats "evil.example/@home" tricks).
 *
 * FAILS CLOSED. The parameter is typed `string` because every current caller
 * coerces before calling, but a guard on a security boundary must not be one
 * refactor away from throwing a TypeError on untrusted input: that turns a
 * hostile `?redirect=` into a 500 instead of a harmless fall back to "/feed".
 * The `typeof` check makes the runtime behaviour match the intent even if a
 * future caller passes a value straight out of `searchParams` or `FormData`.
 */
export function isSafeRedirectPath(value: string): boolean {
  return (
    typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\") &&
    !value.includes("@")
  );
}
