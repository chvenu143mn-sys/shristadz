const INFO_PATHS = new Set(["/about", "/help", "/contact", "/privacy", "/pricing"]);
const INFO_PREFIXES = ["/legal/"];

export function shouldShowLegalFooter(pathname?: string): boolean {
  if (!pathname) return false;
  const path = pathname.split("?")[0].replace(/\/+$/, "") || "/";
  return INFO_PATHS.has(path) || INFO_PREFIXES.some((prefix) => path.startsWith(prefix));
}
