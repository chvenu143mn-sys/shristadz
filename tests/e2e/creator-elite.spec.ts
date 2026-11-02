import { expect, test } from "@playwright/test";
import { cleanupE2eUser, lastE2eUserId, loginAsFreshUser, service, setUserRole } from "./helpers";

// The Elite funnel is a state machine, and the two invariants worth an e2e are
// both about what must NOT happen: approving a paying creator must not silently
// destroy Silver/Gold, and an unacknowledged switch must never be able to run.
// Everything here drives the real routes and RPCs against the real schema — no
// component fakes — because the danger lives in the transitions, not the markup.

type DeleteOutcome = PromiseLike<{ error: { message: string } | null }>;
async function deleteRows(scope: string, query: DeleteOutcome, errors: string[]): Promise<void> {
  const { error } = await query;
  if (error) errors.push(`${scope}: ${error.message}`);
}

/** Cookie-authenticated call to a Next API route (deals/creator-capability pattern). */
async function cookieRequest(
  context: import("@playwright/test").BrowserContext,
  request: import("@playwright/test").APIRequestContext,
  method: "get" | "post",
  path: string,
  data?: unknown
) {
  const cookies = await context.cookies();
  const authCookie = cookies.find((c) => c.name.includes("auth-token"));
  const opts: { headers: Record<string, string>; data?: unknown } = {
    headers: { cookie: authCookie ? `${authCookie.name}=${authCookie.value}` : "" },
  };
  if (data !== undefined) opts.data = data;
  return method === "get" ? request.get(path, opts) : request.post(path, opts);
}

/** Approve as a real ADMIN row, exactly as the admin console does. */
async function approveElite(
  svc: ReturnType<typeof service>,
  grantId: string,
  adminId: string,
  durationDays = 30
) {
  return svc.rpc("decide_elite_request", {
    p_id: grantId,
    p_decision: "APPROVE",
    p_duration_days: durationDays,
    p_admin: adminId,
  });
}

test.describe("Elite grant funnel", () => {
  test.describe.configure({ timeout: 120_000 });

  const adminIds: string[] = [];

  test.afterEach(async () => {
    const errors: string[] = [];
    const svc = service();
    const uid = lastE2eUserId();
    if (uid) {
      // FK-ordered dependents before the User row. EliteGrant cascades, but is
      // deleted explicitly so a schema change cannot turn this cleanup into a
      // silent FK violation.
      await deleteRows(`EliteGrant (${uid})`, svc.from("EliteGrant").delete().eq("userId", uid), errors);
      // PlanEvent is deliberately NOT deleted here. It is an append-only ledger
      // (`tr_plan_event_immutable` refuses DELETE even for service_role) and it
      // has NO foreign key to User, so nothing cascades: a row written by this
      // test stays behind, keyed to a user id that no longer exists.
      //
      // That is a real, accepted cost of an immutable audit trail, not something
      // cleanup can fix — and it must not be "fixed" by relaxing the trigger.
      // Deleting here only produced a teardown error AFTER the test's assertions
      // had already passed, which read as a feature failure when the feature
      // worked. The rows are attributed by the `actor`/`reason` columns, which
      // record the test user, so they remain identifiable.
      await deleteRows(`UsageCounter (${uid})`, svc.from("UsageCounter").delete().eq("userId", uid), errors);
      await deleteRows(`Notification (${uid})`, svc.from("Notification").delete().eq("userId", uid), errors);
      await deleteRows(`AuditLog (${uid})`, svc.from("AuditLog").delete().eq("userId", uid), errors);
    }
    for (const id of adminIds.splice(0)) {
      await deleteRows(`Notification (admin ${id})`, svc.from("Notification").delete().eq("userId", id), errors);
      await deleteRows(`AuditLog (admin ${id})`, svc.from("AuditLog").delete().eq("userId", id), errors);
      await deleteRows(`User (admin ${id})`, svc.from("User").delete().eq("id", id), errors);
      const { error } = await svc.auth.admin.deleteUser(id);
      if (error && error.status !== 404) errors.push(`auth.deleteUser (admin ${id}): ${error.message}`);
    }
    for (const e of await cleanupE2eUser()) errors.push(`cleanupE2eUser: ${e}`);
    if (errors.length) throw new Error(`[cleanup] ${errors.length} error(s):\n- ${errors.join("\n- ")}`);
  });

  async function freshAdmin(svc: ReturnType<typeof service>): Promise<string> {
    const res = await svc.auth.admin.createUser({
      email: `e2e-elite-admin-${Date.now()}@getnayi.test`,
      password: "E2e-Pass-1x!",
      email_confirm: true,
    });
    if (res.error || !res.data.user) throw new Error(`admin createUser failed: ${res.error?.message}`);
    adminIds.push(res.data.user.id);
    await setUserRole(res.data.user.id, "ADMIN");
    return res.data.user.id;
  }

  test("a FREE creator requesting and being approved is switched immediately, with an audited transition", async ({
    context,
    request,
  }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    const svc = service();
    await setUserRole(uid, "CREATOR");

    const submitted = await cookieRequest(context, request, "post", "/api/creator/elite", {
      action: "request",
      note: "Want Elite for the upload queue.",
    });
    expect(submitted.status()).toBe(201);

    const pending = await (await cookieRequest(context, request, "get", "/api/creator/elite")).json();
    expect(pending.state).toBe("REQUESTED");

    const { data: grant } = await svc
      .from("EliteGrant")
      .select("id")
      .eq("userId", uid)
      .eq("state", "REQUESTED")
      .single();
    const adminId = await freshAdmin(svc);

    const decided = await approveElite(svc, grant!.id, adminId, 30);
    expect(decided.error).toBeNull();
    expect((decided.data as { status: string }).status).toBe("ACTIVE");

    // A FREE holder has nothing to preserve, so the grant applies on the spot.
    const { data: user } = await svc.from("User").select('plan, "planStatus"').eq("id", uid).maybeSingle();
    expect(user?.plan).toBe("ELITE");
    expect(user?.planStatus).toBe("ACTIVE");

    // The switch is audited through the ONE writer, never a raw UPDATE.
    const { data: events } = await svc
      .from("PlanEvent")
      .select("event, \"fromPlan\", \"toPlan\", actor")
      .eq("userId", uid)
      .eq("event", "MANUAL_GRANT");
    expect(events?.length).toBe(1);
    expect(events?.[0]).toMatchObject({ fromPlan: "FREE", toPlan: "ELITE" });

    const after = await (await cookieRequest(context, request, "get", "/api/creator/elite")).json();
    expect(after.state).toBe("ACTIVE");
    expect(new Date(after.grant.validUntil).getTime()).toBeGreaterThan(Date.now());
  });

  test("approving a paying creator leaves Silver untouched until they accept the switch", async ({
    context,
    request,
  }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    const svc = service();
    await setUserRole(uid, "CREATOR");

    // The creator is already paying — the plan an approval must not destroy.
    const { error: planErr } = await svc
      .from("User")
      .update({ plan: "PRO", planStatus: "ACTIVE", planRef: "sub_e2e_silver" })
      .eq("id", uid);
    expect(planErr).toBeNull();

    expect(
      (await cookieRequest(context, request, "post", "/api/creator/elite", { action: "request" })).status()
    ).toBe(201);

    const { data: grant } = await svc
      .from("EliteGrant")
      .select("id")
      .eq("userId", uid)
      .eq("state", "REQUESTED")
      .single();
    const adminId = await freshAdmin(svc);

    const decided = await approveElite(svc, grant!.id, adminId, 90);
    expect(decided.error).toBeNull();
    // OFFERED, not ACTIVE: the switch belongs to the creator, not the admin.
    expect((decided.data as { status: string }).status).toBe("OFFERED");

    const { data: afterApprove } = await svc
      .from("User")
      .select('plan, "planStatus", "planRef"')
      .eq("id", uid)
      .maybeSingle();
    expect(afterApprove?.plan).toBe("PRO");
    expect(afterApprove?.planStatus).toBe("ACTIVE");
    expect(afterApprove?.planRef).toBe("sub_e2e_silver"); // their provider sub is intact

    const offered = await (await cookieRequest(context, request, "get", "/api/creator/elite")).json();
    expect(offered.state).toBe("OFFERED");

    // Accepting is the single act that surrenders the paid plan.
    const accepted = await cookieRequest(context, request, "post", "/api/creator/elite", {
      action: "accept",
      id: grant!.id,
    });
    expect(accepted.status()).toBe(200);

    const { data: final } = await svc.from("User").select('plan, "planStatus"').eq("id", uid).maybeSingle();
    expect(final?.plan).toBe("ELITE");
    expect(final?.planStatus).toBe("ACTIVE");

    const { data: events } = await svc
      .from("PlanEvent")
      .select("reason")
      .eq("userId", uid)
      .eq("event", "MANUAL_GRANT");
    expect(events?.[0]?.reason).toMatch(/surrendered/i);

    expect((await (await cookieRequest(context, request, "get", "/api/creator/elite")).json()).state).toBe(
      "ACTIVE"
    );
  });

  test("declining keeps Gold exactly as it was, and the creator may ask again", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    const svc = service();
    await setUserRole(uid, "CREATOR");
    await svc.from("User").update({ plan: "GOLD", planStatus: "ACTIVE" }).eq("id", uid);

    expect(
      (await cookieRequest(context, request, "post", "/api/creator/elite", { action: "request" })).status()
    ).toBe(201);
    const { data: grant } = await svc
      .from("EliteGrant")
      .select("id")
      .eq("userId", uid)
      .eq("state", "REQUESTED")
      .single();
    const adminId = await freshAdmin(svc);
    expect((await approveElite(svc, grant!.id, adminId, 30)).error).toBeNull();

    const declined = await cookieRequest(context, request, "post", "/api/creator/elite", {
      action: "decline",
      id: grant!.id,
    });
    expect(declined.status()).toBe(200);

    const { data: user } = await svc.from("User").select("plan").eq("id", uid).maybeSingle();
    expect(user?.plan).toBe("GOLD");

    // Declining closes the row, so the open-request guard lets them try again.
    expect(
      (await cookieRequest(context, request, "post", "/api/creator/elite", { action: "request" })).status()
    ).toBe(201);
    expect((await (await cookieRequest(context, request, "get", "/api/creator/elite")).json()).state).toBe(
      "REQUESTED"
    );
  });

  test("a rejected creator can re-request, and the feedback reaches them", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    const svc = service();
    await setUserRole(uid, "CREATOR");
    expect(
      (await cookieRequest(context, request, "post", "/api/creator/elite", { action: "request" })).status()
    ).toBe(201);

    const { data: grant } = await svc
      .from("EliteGrant")
      .select("id")
      .eq("userId", uid)
      .eq("state", "REQUESTED")
      .single();
    const adminId = await freshAdmin(svc);

    const rejected = await svc.rpc("decide_elite_request", {
      p_id: grant!.id,
      p_decision: "REJECT",
      p_feedback: "Eligibility could not be verified.",
      p_admin: adminId,
    });
    expect(rejected.error).toBeNull();

    // A rejection is never a dead end — no plan change, and the door reopens.
    const { data: user } = await svc.from("User").select("plan").eq("id", uid).maybeSingle();
    expect(user?.plan).toBe("FREE");

    const seen = await (await cookieRequest(context, request, "get", "/api/creator/elite")).json();
    expect(seen.state).toBe("REJECTED");
    expect(seen.grant.feedback).toMatch(/Eligibility/);

    expect(
      (await cookieRequest(context, request, "post", "/api/creator/elite", { action: "request" })).status()
    ).toBe(201);
    expect((await (await cookieRequest(context, request, "get", "/api/creator/elite")).json()).state).toBe(
      "REQUESTED"
    );
  });
});
