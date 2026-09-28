export const USER_ROLES = new Set(["USER", "CREATOR", "BRAND", "ADMIN", "SUSPENDED"]);
export const VIDEO_STATUSES = new Set(["DRAFT", "PENDING", "PUBLISHED", "REJECTED", "REMOVED", "FLAGGED"]);
export const REPORT_STATUSES = new Set(["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED", "ESCALATED"]);

export function normalizeText(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").trim();
}

export function isInSet(value: unknown, set: Set<string>): value is string {
  return typeof value === "string" && set.has(value.toUpperCase());
}