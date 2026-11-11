import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit, isInSet, USER_ROLES } from "@/lib/validate";
import { notifyUser, planLabel } from "@/lib/notify";
import { PLAN_IDS } from "@/lib/plans";
import type { Database } from "@/types/database.types";

/**
 * SEC-025: admin_role is the column the platform always meant to carry
 * finer-grained panel authority (202608150001_legal_schema.sql), and until this
 * change exactly one route honoured it  -  so any admin could suspend, demote or
 * un-verify a PEER admin. Acting on another ADMIN now requires SUPER_ADMIN;
 * every action against an ordinary account is unchanged.
 *
 * Fail closed: if the target's or the caller's row cannot be read, the action is
 * denied. An unreadable target is never assumed to be an ordinary user.
 */
async function mayActOn(
  admin: ReturnType<typeof createAdminClient>,
  callerId: string,
  targetId: string
): Promise<boolean> {
  const { data: caller, error: callerErr } = await admin
    .from("User")
    .select("admin_role")
    .eq("id", callerId)
    .maybeSingle();
  if (callerErr || !caller) return false;

  const { data: target, error: targetErr } = await admin
    .from("User")
    .select("isAdmin, role")
    .eq("id", targetId)
    .maybeSingle();
  if (targetErr || !target) return false;

  const targetIsAdmin = target.isAdmin === true || target.role === "ADMIN";
  if (!targetIsAdmin) return true;
  return caller.admin_role === "SUPER_ADMIN";
}

const PEER_ADMIN_DENIED = "Only a super admin can act on another admin's account";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.toLowerCase();
    const suspended = searchParams.get("suspended");
    const page = clampInt(searchParams.get("page"), 1);
    const pageSize = clampLimit(searchParams.get("limit"), 100, 50);
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = admin
      .from("User")
      .select('id, name, username, email, role, isVerified, isAdmin, followerCount, videoCount, createdAt, "accountStatus", "purgeAt", "deletedAt", plan, "planStatus", "planRenewsAt"', { count: "exact" })
      .order("createdAt", { ascending: false })
      .range(from, to);
    if (suspended === "true") query = query.eq("role", "SUSPENDED");
    else if (suspended === "false") query = query.neq("role", "SUSPENDED");
    // Server-side name/username/email search so matches beyond the first
    // page are found. Email uses exact-domain-safe ilike on the column.
    // This .or() is the WHOLE predicate  -  there is deliberately no post-fetch
    // filter. Filtering after .range() shrinks the page below pageSize while
    // `count` (and therefore `total`/`hasMore`) still describes the unfiltered
    // match set, and matches outside the fetched window are never shown.
    if (q) {
      const safe = q.replace(/[%_\\]/g, "\\$&").replace(/[,"()]/g, "").slice(0, 100);
      if (safe) query = query.or(`name.ilike.%${safe}%,username.ilike.%${safe}%,email.ilike.%${safe}%`);
    }

    const { data: users, error, count } = await query;
    if (error) throw error;

    const rows = (users ?? [])
      .map((u) => {
        const row = u as any as Record<string, unknown>;
        const accountStatus = (row.accountStatus as string) ?? "ACTIVE";
        const role = (row.role as string) ?? "USER";
        const createdAt = row.createdAt as string | null;
        return {
          id: row.id,
          name: (row.name as string) || (row.username as string),
          handle: `@${row.username}`,
          email: row.email as string,
          role: role.toLowerCase(),
          status: accountStatus === "DELETED"
            ? "deleted"
            : role === "SUSPENDED"
              ? "suspended"
              : accountStatus === "DEACTIVATED"
                ? "deactivated"
                : accountStatus === "DELETION_PENDING"
                  ? "deletion-pending"
                  : "active",
          purgeAt: (row.purgeAt as string | null) ?? null,
          isVerified: row.isVerified as boolean,
          isAdmin: row.isAdmin as boolean,
          plan: (row.plan as string) ?? "FREE",
          planStatus: (row.planStatus as string) ?? "NONE",
          planRenewsAt: (row.planRenewsAt as string | null) ?? null,
          followers: (row.followerCount as number) ?? 0,
          videos: (row.videoCount as number) ?? 0,
          joined: createdAt ? new Date(createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
        };
      });

    return NextResponse.json({
      users: rows,
      total: typeof count === "number" ? count : rows.length,
      page,
      pageSize,
      hasMore: typeof count === "number" ? from + rows.length < count : false,
    });
  } catch (error) {
    console.error("Admin users API error:", error);
    return adminError(request, "Failed to fetch users", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const admin = createAdminClient();
    const { id, role, isVerified, plan } = await request.json();
    if (!id) return adminError(request, "id is required", 400);
    if (id === auth.user.id) {
      return adminError(request, "cannot change own status", 400);
    }
    if (!(await mayActOn(admin, auth.user.id, id))) {
      return adminError(request, PEER_ADMIN_DENIED, 403);
    }
    const patch = {} as Record<string, unknown>;
    if (role !== undefined) {
      if (!isInSet(role, USER_ROLES)) {
        return adminError(request, "Invalid role", 400);
      }
      const normalized = role.toUpperCase();
      if (normalized === "ADMIN") {
        return adminError(request, "Promotions require two-admin approval  -  use the /promotions workflow", 400);
      }
      patch.role = normalized;
    }
    if (isVerified !== undefined) {
      if (typeof isVerified !== "boolean") {
        return adminError(request, "isVerified must be a boolean", 400);
      }
      patch.isVerified = isVerified;
    }
    if (Object.keys(patch).length === 0) {
      return adminError(request, "no changes", 400);
    }
    const { data: before } = await admin.from("User").select("role, isVerified, previous_role").eq("id", id).maybeSingle();
    const beforeTyped = before as any;
    // Role-preserving suspend/reinstate (202611081000_users_previous_role):
    // suspending stashes the pre-suspension role in previous_role; reinstating
    // restores it instead of hard-coding USER.
    if (patch.role !== undefined && beforeTyped?.role) {
      if (patch.role === "SUSPENDED") {
        if (beforeTyped.role !== "SUSPENDED") {
          patch.previous_role = beforeTyped.role;
        }
      } else if (beforeTyped.role === "SUSPENDED") {
        patch.role = beforeTyped.previous_role ?? patch.role;
        patch.previous_role = null;
      }
    }
    // `.select("id")` so a mistyped/stale id answers 404 instead of a green
    // "updated" toast and an audit row for a write that touched 0 rows.
    const { data: updated, error } = await admin.from("User").update(patch as any).eq("id", id).select("id");
    if (error) throw error;
    if (!updated || updated.length === 0) {
      return adminError(request, "User not found", 404);
    }
    await logAdminAction({
      action: "user.update",
      resourceType: "User",
      resourceId: id,
      before: {
        role: beforeTyped?.role,
        isVerified: beforeTyped?.isVerified,
        ...(beforeTyped?.previous_role != null ? { previous_role: beforeTyped.previous_role } : {}),
      },
      after: {
        role: patch.role,
        isVerified: patch.isVerified,
        ...(patch.previous_role !== undefined ? { previous_role: patch.previous_role } : {}),
      },
      request,
    });
    if (patch.role !== undefined && beforeTyped?.role !== patch.role) {
      if (patch.role === "SUSPENDED") {
        await notifyUser({
          userId: id,
          type: "ACCOUNT_UPDATE",
          title: "Account suspended",
          body: "Your account has been suspended. You can't post, comment or interact until it's reactivated.",
          data: { action: "suspended" },
        });
      } else if (beforeTyped?.role === "SUSPENDED") {
        await notifyUser({
          userId: id,
          type: "ACCOUNT_UPDATE",
          title: "Account reactivated",
          body: "Your account has been reactivated. You can post, comment and interact again.",
          data: { action: "reactivated" },
        });
      }
    }
    if (patch.isVerified !== undefined && beforeTyped?.isVerified === false) {
      await notifyUser({
        userId: id,
        type: "ACCOUNT_UPDATE",
        title: "You're verified",
        body: "Your account now carries the verified badge.",
        data: { action: "verified" },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin user update error:", error);
    return adminError(request, "Failed to update user", 500);
  }
}

/**
 * POST  -  manual subscription grant/revoke (first-100-Pros workflow).
 *
 * Goes through apply_plan_event() so the change is validated against the
 * subscription state machine and always writes a PlanEvent audit row. A reason
 * is mandatory: every manual entitlement must be traceable (audit Phase 28).
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : null;
    const plan = typeof body?.plan === "string" ? body.plan.toUpperCase() : null;
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

    if (!id) return adminError(request, "id is required", 400);
    if (!plan || !isInSet(plan, PLAN_IDS)) {
      return adminError(request, "Invalid plan", 400);
    }
    if (plan === "ELITE") {
      return adminError(request, "Elite is granted via the applications pipeline only", 400);
    }
    if (reason.length < 3) {
      return adminError(request, "A reason is required (min 3 characters)", 400);
    }

    const admin = createAdminClient();
    if (!(await mayActOn(admin, auth.user.id, id))) {
      return adminError(request, PEER_ADMIN_DENIED, 403);
    }
    const { data: before, error: readErr } = await admin
      .from("User")
      .select('plan, "planStatus"')
      .eq("id", id)
      .maybeSingle();
    if (readErr) throw readErr;
    if (!before) return adminError(request, "User not found", 404);

    const isRevoke = plan === "FREE";
    const { error: rpcErr } = await admin.rpc("apply_plan_event", {
      p_user_id: id,
      p_event: isRevoke ? "MANUAL_REVOKE" : "MANUAL_GRANT",
      p_to_plan: plan,
      p_to_status: isRevoke ? "EXPIRED" : "ACTIVE",
      p_reason: reason,
      p_actor: auth.user.id,
      p_meta: { source: "admin_manual", adminId: auth.user.id },
    });
    if (rpcErr) throw rpcErr;

    await logAdminAction({
      action: isRevoke ? "user.plan.revoke" : "user.plan.grant",
      resourceType: "User",
      resourceId: id,
      before: { plan: before.plan, status: before.planStatus },
      after: { plan, status: isRevoke ? "EXPIRED" : "ACTIVE" },
      request,
    });

    await notifyUser({
      userId: id,
      type: "ACCOUNT_UPDATE",
      title: isRevoke ? "Plan ended" : "Plan activated",
      body: isRevoke
        ? "Your plan has been removed. You're on the Free plan now."
        : `You're now on the ${planLabel(plan)} plan. Enjoy the new perks.`,
      data: { action: isRevoke ? "plan_revoked" : "plan_granted", plan },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin plan update error:", error);
    return adminError(request, "Failed to update plan", 500);
  }
}
