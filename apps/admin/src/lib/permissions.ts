import { isAdminRole } from "./gate-security";

export type ModerationTarget = { id: string; role?: string | null; isAdmin?: boolean | null };

export function adminSuperUsers(): Set<string> {
  const raw = process.env.ADMIN_SUPER_USER_IDS ?? "";
  return new Set(raw.split(",").map((s) => s.trim()).filter(Boolean));
}

/**
 * Destructive moderation must never be self-directed, and a peer admin may
 * only be targeted by a configured super user. Returns null when allowed.
 */
export function moderationPermissionDenied(
  actor: { id: string; role: string; isAdmin: boolean },
  target: ModerationTarget
): { code: string; message: string } | null {
  if (actor.id === target.id) {
    return { code: "self_action_forbidden", message: "You cannot moderate your own content" };
  }
  if (isAdminRole(target) && !adminSuperUsers().has(actor.id)) {
    return {
      code: "admin_target_requires_super_user",
      message: "Only a super user can moderate another admin",
    };
  }
  return null;
}

export function moderationReason(value: unknown): { reason: string | null; invalid?: boolean } {
  if (value === undefined || value === null || value === "") return { reason: null };
  if (typeof value !== "string") return { reason: null, invalid: true };
  const trimmed = value.trim();
  if (!trimmed) return { reason: null, invalid: true };
  return { reason: trimmed.slice(0, 500) };
}
