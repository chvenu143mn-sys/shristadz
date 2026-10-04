export const USER_ROLES = new Set(["USER", "CREATOR", "BRAND", "ADMIN", "SUSPENDED"]);
export const VIDEO_STATUSES = new Set(["DRAFT", "PENDING", "PUBLISHED", "REJECTED", "REMOVED", "FLAGGED"]);
export const REPORT_STATUSES = new Set(["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED", "ESCALATED"]);

export const DEAL_STATUSES = new Set(["DRAFT", "PENDING_REVIEW", "ACTIVE", "EXPIRED", "ARCHIVED"]);

export const DEAL_TRANSITIONS: Record<string, readonly string[]> = {
  DRAFT: ["PENDING_REVIEW", "ARCHIVED"],
  PENDING_REVIEW: ["ACTIVE", "DRAFT", "ARCHIVED"],
  ACTIVE: ["EXPIRED", "ARCHIVED"],
  EXPIRED: ["ACTIVE", "ARCHIVED"],
  ARCHIVED: [],
};

export function dealTransitionOk(from: string, to: string): boolean {
  return (DEAL_TRANSITIONS[from] ?? []).includes(to);
}

export function normalizeText(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").trim();
}

export function isInSet(value: unknown, set: Set<string>): value is string {
  return typeof value === "string" && set.has(value.toUpperCase());
}