import { expect, test } from "@playwright/test";
import { cleanupE2eUser, lastE2eUserId, loginAsFreshUser, service, seedBrandApplication, seedCreatorApplication, setUserRole } from "./helpers";

// supabase-js resolves { error } instead of throwing, so awaiting a delete and
// moving on never notices a failure. Collect every error and throw once at the
// end of afterEach — cleanup stays best-effort after a test failure but is
// never silently broken (same pattern brand-application.spec/path-screen.spec
// use; the shared helper's own errors are folded in below). (review fix 2)
type DeleteOutcome = PromiseLike<{ error: { message: string } | null }>;
async function deleteRows(scope: string, query: DeleteOutcome, errors: string[]): Promise<void> {
  const { error } = await query;
  if (error) errors.push(`${scope}: ${error.message}`);
}

let reviewAdminId: string | null = null;

/** Cookie-authenticated call to a Next API route (deals.spec pattern). */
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

/** Snapshot the plan + monthly upload quota the capability tests must not disturb. */
async function snapshotPlanAndQuota(
  uid: string
): Promise<{ plan: string | null; planStatus: string | null; used: number }> {
  const svc = service();
  const { data: user, error: userErr } = await svc
    .from("User")
    .select('plan, "planStatus"')
    .eq("id", uid)
    .maybeSingle();
  if (userErr) throw new Error(`plan snapshot read failed: ${userErr.message}`);
  const { data: counter, error: counterErr } = await svc
    .from("UsageCounter")
    .select("used, metric, period")
    .eq("userId", uid)
    .eq("metric", "video_upload")
    .eq("period", `${new Date().getUTCFullYear()}-${String(new Date().getUTCMonth() + 1).padStart(2, "0")}`)
    .maybeSingle();
  if (counterErr) throw new Error(`quota snapshot read failed: ${counterErr.message}`);
  return {
    plan: user?.plan ?? null,
    planStatus: user?.planStatus ?? null,
    used: counter?.used ?? 0,
  };
}

test.describe("Creator capability preservation (spec §17 test 7)", () => {
  test.describe.configure({ timeout: 120_000 });

  test.afterEach(async () => {
    const errors: string[] = [];
    const svc = service();
    const uid = lastE2eUserId();
    if (uid) {
      // FK-ordered dependents before the User row (BrandApplication cascades,
      // but UsageCounter/Notification/AuditLog are keyed by userId with no FK).
      // These run BEFORE the admin block: BrandApplication.reviewedById points
      // at the review admin, so the admin row cannot go first.
      await deleteRows(`UsageCounter (${uid})`, svc.from("UsageCounter").delete().eq("userId", uid), errors);
      await deleteRows(`VideoUpload (${uid})`, svc.from("VideoUpload").delete().eq("userId", uid), errors);
      await deleteRows(`Video (${uid})`, svc.from("Video").delete().eq("creatorId", uid), errors);
      await deleteRows(`BrandApplication (${uid})`, svc.from("BrandApplication").delete().eq("userId", uid), errors);
      await deleteRows(`CreatorApplication (${uid})`, svc.from("CreatorApplication").delete().eq("userId", uid), errors);
      await deleteRows(`Notification (${uid})`, svc.from("Notification").delete().eq("userId", uid), errors);
      await deleteRows(`AuditLog (${uid})`, svc.from("AuditLog").delete().eq("userId", uid), errors);
    }
    if (reviewAdminId) {
      const id = reviewAdminId;
      reviewAdminId = null;
      // Belt-and-suspenders: clear review references in either direction so the
      // User delete below cannot hit a reviewedById FK no matter the row order.
      await deleteRows(
        `BrandApplication.reviewedById (admin ${id})`,
        svc.from("BrandApplication").update({ reviewedById: null }).eq("reviewedById", id),
        errors
      );
      await deleteRows(
        `CreatorApplication.reviewedById (admin ${id})`,
        svc.from("CreatorApplication").update({ reviewedById: null }).eq("reviewedById", id),
        errors
      );
      await deleteRows(`Notification (admin ${id})`, svc.from("Notification").delete().eq("userId", id), errors);
      await deleteRows(`AuditLog (admin ${id})`, svc.from("AuditLog").delete().eq("userId", id), errors);
      await deleteRows(`User (admin ${id})`, svc.from("User").delete().eq("id", id), errors);
      const { error } = await svc.auth.admin.deleteUser(id);
      if (error && error.status !== 404) errors.push(`auth.deleteUser (admin ${id}): ${error.message}`);
    }
    for (const e of await cleanupE2eUser()) errors.push(`cleanupE2eUser: ${e}`);
    if (errors.length) throw new Error(`[cleanup] ${errors.length} error(s):\n- ${errors.join("\n- ")}`);
  });

  test("approved creator converted to BRAND keeps every creator capability", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    const svc = service();

    // Fixture: creator with an APPROVED creator application + paid plan.
    // No pre-existing e2e subscription fixture exists — plan is seeded via the
    // same User.plan/planStatus columns getSubscription reads. See task-12 report.
    await setUserRole(uid, "CREATOR");
    await seedCreatorApplication(uid, "APPROVED");
    const { error: planErr } = await svc
      .from("User")
      .update({ plan: "PRO", planStatus: "ACTIVE" })
      .eq("id", uid);
    if (planErr) throw new Error(`plan seed failed: ${planErr.message}`);

    // Snapshot BEFORE the conversion: the invariant under test is that flipping
    // CREATOR → BRAND touches User.role and nothing else — plan and quota must
    // be byte-identical across the review RPC.
    const before = await snapshotPlanAndQuota(uid);

    // Brand application → review APPROVE flips role CREATOR → BRAND (the
    // conversion path under test). Capability must survive the flip.
    const adminUser = await svc.auth.admin.createUser({
      email: `e2e-cap-admin-${Date.now()}@getnayi.test`,
      password: "E2e-Pass-1x!",
      email_confirm: true,
    });
    if (adminUser.error || !adminUser.data.user) throw new Error(`admin createUser failed: ${adminUser.error?.message}`);
    reviewAdminId = adminUser.data.user.id;
    await setUserRole(reviewAdminId, "ADMIN");

    const baId = await seedBrandApplication(uid, { status: "PENDING" });
    const { error: reviewErr } = await svc.rpc("review_brand_application", {
      p_id: baId,
      p_decision: "APPROVE",
      p_feedback: null,
      p_admin_user_id: reviewAdminId,
    });
    expect(reviewErr).toBeNull();

    const { data: afterRole } = await svc.from("User").select("role").eq("id", uid).maybeSingle();
    expect(afterRole?.role).toBe("BRAND"); // conversion happened — this is the premise

    // The conversion itself must move plan and quota by zero bytes.
    const converted = await snapshotPlanAndQuota(uid);
    expect(converted.plan).toBe(before.plan);
    expect(converted.planStatus).toBe(before.planStatus);
    expect(converted.used).toBe(before.used);

    // /upload must NOT bounce a BRAND-with-approved-application to /become-creator
    const page = await context.newPage();
    await page.goto("/upload", { waitUntil: "domcontentloaded" });
    expect(page.url()).not.toMatch(/\/become-creator/);
    expect(page.url()).toMatch(/\/upload/);
    await page.close();

    // /creator/workspace and /settings/billing render (200), no redirect away
    const ws = await context.request.get("/creator/workspace");
    expect(ws.status()).toBe(200);
    expect(ws.url()).not.toMatch(/\/become-creator/);
    const billing = await context.request.get("/settings/billing");
    expect(billing.status()).toBe(200);

    // create-upload POST: the capability gate must let this BRAND-with-approved-
    // application THROUGH — a gate denial answers 403 CREATOR_APPROVAL_REQUIRED
    // before any Bunny call. The full tus mint additionally needs a live Bunny
    // Stream key, and this environment's BUNNY_STREAM_API_KEY is stale
    // (video.bunnycdn.com answers 401 for every local env file while the storage
    // key still answers 200), so a 500 here is Bunny failing DOWNSTREAM of the
    // gate, not the gate denying. Both branches prove the pass-through; the 200
    // branch pins the payload for when the key is healthy again.
    const createRes = await cookieRequest(context, request, "post", "/api/videos/create-upload", {
      title: "E2E capability pin",
      fileType: "video/mp4",
      fileSize: 1024 * 1024,
    });
    const createStatus = createRes.status();
    expect(createStatus).not.toBe(403);
    expect(createStatus).not.toBe(429);
    const createBody = await createRes.json().catch(() => ({}));
    if (createStatus === 200) {
      expect(typeof createBody?.data?.guid).toBe("string");
      expect(typeof createBody?.data?.uploadEndpoint).toBe("string");
      expect(typeof createBody?.data?.uploadHeaders).toBe("object");
    } else {
      console.warn(
        `[capability] create-upload answered ${createStatus}: Bunny Stream key stale in this env — gate passed, tus mint NOT verified end-to-end`
      );
      expect(createStatus).toBe(500);
      expect(JSON.stringify(createBody)).toMatch(/Upload failed/);
    }

    // analytics endpoint → 200 (PRO/ACTIVE plan)
    const analyticsRes = await cookieRequest(context, request, "get", "/api/creator/analytics?range=d30");
    expect(analyticsRes.status()).toBe(200);
    const analyticsBody = await analyticsRes.json();
    expect(analyticsBody).toHaveProperty("analytics");

    // Plan + quota after the probes: plan identical to the pre-conversion
    // snapshot, and quota moves only by the reservation our own create-upload
    // made — 1 when a session was minted, 0 when Bunny rejected it downstream
    // (the route releases the slot on every failure path). Never 2.
    const after = await snapshotPlanAndQuota(uid);
    expect(after.plan).toBe(before.plan);
    expect(after.planStatus).toBe(before.planStatus);
    expect(after.used).toBe(before.used + (createStatus === 200 ? 1 : 0));
  });

  test("pure BRAND (no approved application) still cannot upload", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    await setUserRole(uid, "BRAND");
    // NO CreatorApplication row — pure BRAND, capability must be false.

    // /upload pushes a capability-less BRAND into the creator funnel: it leaves
    // /upload for /become-creator, whose legacy forwarder lands on
    // /settings/billing?intent=creator (the exact chain upload-gate.spec pins —
    // both hops can complete before waitForURL attaches, so match either).
    const page = await context.newPage();
    await page.goto("/upload", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/(become-creator|settings\/billing)/, { timeout: 30_000 });
    expect(page.url()).not.toMatch(/\/upload/);
    expect(page.url()).toMatch(/\/(become-creator|settings\/billing)/);
    await page.close();

    // create-upload POST → 403 (gateVideoUpload denies: no approved application)
    const createRes = await cookieRequest(context, request, "post", "/api/videos/create-upload", {
      title: "E2E pure brand should deny",
      fileType: "video/mp4",
      fileSize: 1024 * 1024,
    });
    expect(createRes.status()).toBe(403);
    const createBody = await createRes.json().catch(() => ({}));
    expect(JSON.stringify(createBody)).toMatch(/approved creators|apply/i);
  });
});
