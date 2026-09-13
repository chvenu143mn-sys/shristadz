/**
 * Shared open-redirect guard. A redirect value is safe only when it is a
 * same-origin path: starts with "/", is not protocol-relative ("//host"),
 * and contains no backslash (browsers normalize "/\evil.example" to an
 * external URL) and no userinfo "@" (defeats "evil.example/@home" tricks).
 */
export function isSafeRedirectPath(value: string): boolean {
  return (
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\") &&
    !value.includes("@")
  );
}
