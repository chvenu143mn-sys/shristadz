import { expect, test } from "@playwright/test";
import { loginAsFreshUser, cleanupE2eUser, lastE2eUserId, setUserRole, service, accessTokenFrom, seedBrandApplication } from "./helpers";

// supabase-js resolves { error } instead of throwing, so an empty try/catch never
// fires on a failed delete. Collect every failure and throw once at the end:
// cleanup stays best-effort after a test failure but is never silently broken.
type DeleteOutcome = PromiseLike<{ error: { message: string } | null }>;
async function deleteRows(scope: string, query: DeleteOutcome, errors: string[]): Promise<void> {
  const { error } = await query;
  if (error) errors.push(`${scope}: ${error.message}`);
}

// Children that must be removed before their auth-deleted User row can go
// (same order the account-lifecycle purge in
// supabase/migrations/20260831040000_account_lifecycle_consolidated.sql uses).
const ORPHAN_DEPENDENT_DELETES: Array<[table: string, column: string]> = [
  ["CreatorProfile", "userId"],
  ["CreatorApplication", "userId"],
  ["Notification", "userId"],
  ["AuditLog", "userId"],
  ["Like", "userId"],
  ["Save", "userId"],
  ["Follow", "followerId"],
  ["Follow", "followingId"],
  ["push_subscriptions", "user_id"],
  ["push_delivery_queue", "user_id"],
  ["notification_events", "user_id"],
  ["user_consents", "user_id"],
  ["user_notification_preferences", "user_id"],
  ["user_agreement_acceptances", "user_id"],
  ["saved_product_alerts", "user_id"],
  ["search_misses", "user_id"],
  ["watch_progress", "viewer_id"],
  ["VideoUpload", "userId"],
  ["Video", "creatorId"],
  ["Comment", "userId"],
  ["BrandProfile", "userId"],
  ["BrandApplication", "userId"],
];

// One shared purge predicate, used for BOTH candidate selection and the
// post-condition recompute so the filters can never drift apart.
// Fixture namespace only: `helpers.ts` creates every disposable user with an
// `@getnayi.test` email (`e2e-feed-…`, `e2e-victim-…`), so a live account is
// untouchable by this sweep even if the other guards fail. Lifecycle tombstones
// (DELETED / DELETION_PENDING / @getnayi.invalid) are intentional and skipped.
function isFixtureOrphan(
  user: { id: string; email: string | null; accountStatus?: string | null },
  authIds: Set<string>
): boolean {
  return (
    (user.email ?? "").endsWith("@getnayi.test") &&
    !authIds.has(user.id) &&
    user.accountStatus !== "DELETED" &&
    user.accountStatus !== "DELETION_PENDING" &&
    !(user.email ?? "").endsWith("@getnayi.invalid")
  );
}

let victimId: string | null = null;
let seededCategoryId: string | null = null;
let adminId: string | null = null;
// Extra fixture users created INSIDE review tests (applicants, cap subjects).
// Tracked so afterEach purges them even when a mid-test assertion fails and the
// inline delete never runs — the hygiene gate requires zero leaked rows.
const extraUserIds: string[] = [];

// Fan-out notification ids created by THIS spec's REST submits. The submit RPC
// inserts one ACCOUNT_UPDATE per admin account (data.kind='brand_application',
// data.applicationId=<the row just inserted>) — rows addressed to LIVE admin
// accounts that no fixture userId-keyed delete can ever match. Captured here,
// keyed by the applicationId of a row this run created (a uuid no other run can
// hold), then purged BY ID in afterEach: a kind-keyed or time-keyed sweep would
// delete real applicants' notifications the moment SP1 ships, and would race a
// parallel creator-capability run's rows. (review fix 1)
const fanOutNotificationIds = new Set<string>();

/** Cookie-authenticated REST submit to /api/brand/application (deals.spec pattern). */
async function restSubmitBrandApplication(
  context: import("@playwright/test").BrowserContext,
  request: import("@playwright/test").APIRequestContext,
  body: Record<string, unknown>
) {
  const cookies = await context.cookies();
  const authCookie = cookies.find((c) => c.name.includes("auth-token"));
  const res = await request.post("/api/brand/application", {
    headers: { cookie: authCookie ? `${authCookie.name}=${authCookie.value}` : "" },
    data: body,
  });
  if (res.status() === 201) {
    const payload = (await res.json().catch(() => null)) as { application?: { applicationId?: string } } | null;
    const applicationId = payload?.application?.applicationId;
    if (!applicationId) throw new Error(`submit answered 201 without an applicationId: ${JSON.stringify(payload)}`);
    const { data, error } = await service()
      .from("Notification")
      .select("id")
      .eq("data->>applicationId", applicationId);
    if (error) throw new Error(`fan-out capture failed for application ${applicationId}: ${error.message}`);
    if (!data?.length) throw new Error(`submit ${applicationId} wrote no notification rows — fan-out contract changed`);
    for (const row of data) fanOutNotificationIds.add(row.id);
  }
  return res;
}

const VALID_BRAND_BODY = {
  brandName: "E2E Security Brand",
  website: "https://e2e-sec.test",
  category: "Beauty",
  contactEmail: "brand@e2e-sec.test",
  pitch: "E2E security-suite fixture pitch, ten chars min.",
};

test.describe("Application RPC authorization", () => {
  test.describe.configure({ timeout: 60_000 });

  // One-time (idempotent) sweep of leaks left by PRIOR runs of this and other
  // e2e specs: fixture Category rows and fixture-namespace User rows whose auth
  // counterpart is already gone. ALL reads happen before ANY mutation (guards
  // first); dependents first, then User, then Category. Live accounts and
  // lifecycle tombstones are never candidates — see isFixtureOrphan.
  test.beforeAll(async () => {
    const errors: string[] = [];
    const svc = service();

    // Read the User table FIRST, then list auth users: every candidate row then
    // existed before the auth listing ran, and auth users are created before
    // their User row (handle_new_user trigger fires on the auth insert), so a
    // signup racing the sweep can only be confirmed — never misclassified as
    // orphaned (TOCTOU fix).
    const { data: users, error: userErr } = await svc.from("User").select('id, email, "accountStatus"');
    if (userErr) errors.push(`User select: ${userErr.message}`);

    const authIds = new Set<string>();
    let page = 1;
    for (;;) {
      const { data, error } = await svc.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) { errors.push(`auth.listUsers page ${page}: ${error.message}`); break; }
      data.users.forEach((u) => authIds.add(u.id));
      if (data.users.length < 1000) break;
      page += 1;
      if (page > 100) { errors.push("auth.listUsers exceeded 100 pages — refusing to guess the orphan set"); break; }
    }

    const { data: cats, error: catErr } = await svc.from("Category").select("id").like("id", "e2e-cat-%");
    if (catErr) errors.push(`Category select: ${catErr.message}`);
    const catIds = (cats ?? []).map((c) => c.id);

    const orphanIds = (users ?? [])
      .filter((u) => isFixtureOrphan(u, authIds))
      .map((u) => u.id);

    // Guards: if ANY read above failed the candidate sets are unreliable —
    // abort before a single destructive statement runs.
    if (errors.length) {
      throw new Error(`[sweep] aborted before mutating: ${errors.length} read error(s):\n- ${errors.join("\n- ")}`);
    }

    // Destructive steps — reached only after every guard passed.
    if (catIds.length) {
      await deleteRows(
        "CreatorProfile (e2e-cat refs)",
        svc.from("CreatorProfile").delete().in("categoryId", catIds),
        errors
      );
    }
    if (orphanIds.length) {
      for (const [table, column] of ORPHAN_DEPENDENT_DELETES) {
        await deleteRows(`${table} (orphans)`, svc.from(table).delete().in(column, orphanIds), errors);
      }
      await deleteRows("User (orphans)", svc.from("User").delete().in("id", orphanIds), errors);
    }
    if (catIds.length) {
      await deleteRows("Category (e2e-cat)", svc.from("Category").delete().in("id", catIds), errors);
    }

    // Post-conditions: the sweep must actually leave zero fixture leftovers.
    // Uses the SAME isFixtureOrphan predicate as the purge filter so the two
    // can never drift (previously the recompute omitted the email exclusions).
    const { data: catsLeft, error: catsLeftErr } = await svc.from("Category").select("id").like("id", "e2e-cat-%");
    if (catsLeftErr) errors.push(`[sweep] Category re-select: ${catsLeftErr.message}`);
    else if (catsLeft?.length) errors.push(`[sweep] e2e-cat Category rows still present: ${catsLeft.map((c) => c.id).join(", ")}`);
    const { data: usersLeft, error: usersLeftErr } = await svc.from("User").select('id, email, "accountStatus"');
    if (usersLeftErr) errors.push(`[sweep] User re-select: ${usersLeftErr.message}`);
    else {
      const stillOrphaned = (usersLeft ?? [])
        .filter((u) => isFixtureOrphan(u, authIds))
        .map((u) => u.id);
      if (stillOrphaned.length) errors.push(`[sweep] orphan fixture User rows still present: ${stillOrphaned.join(", ")}`);
    }

    if (errors.length) throw new Error(`[sweep] prior-run leak cleanup failed (${errors.length} error(s)):\n- ${errors.join("\n- ")}`);
    console.log(`[sweep] purged ${orphanIds.length} orphaned fixture User row(s) and ${catIds.length} e2e-cat Category row(s)`);
  });

  test.afterEach(async () => {
    const errors: string[] = [];
    const svc = service();
    const mainUid = lastE2eUserId();
    // Captured BEFORE the blocks below pop these slots: submit RPCs fan a
    // brand_application notification out to EVERY admin (including the 3 live
    // admin accounts), and only fixture-owned rows get the userId deletes.
    const fixtureIds = [mainUid, victimId, adminId, ...extraUserIds].filter((v): v is string => Boolean(v));

    // 1) CreatorProfile + BrandProfile first: their FKs on "userId"/"categoryId"
    //    block both the Category delete below and cleanupE2eUser()'s User-row
    //    delete. BrandProfile does not cascade on User delete.
    if (mainUid) {
      await deleteRows(`CreatorProfile (main ${mainUid})`, svc.from("CreatorProfile").delete().eq("userId", mainUid), errors);
      await deleteRows(`BrandProfile (main ${mainUid})`, svc.from("BrandProfile").delete().eq("userId", mainUid), errors);
    }
    if (victimId) {
      await deleteRows(`CreatorProfile (victim ${victimId})`, svc.from("CreatorProfile").delete().eq("userId", victimId), errors);
      await deleteRows(`BrandProfile (victim ${victimId})`, svc.from("BrandProfile").delete().eq("userId", victimId), errors);
    }

    // 2) seeded Category — unblocked once no CreatorProfile references it.
    if (seededCategoryId) {
      const { error } = await svc.from("Category").delete().eq("id", seededCategoryId);
      if (error) errors.push(`Category (${seededCategoryId}): ${error.message}`);
      else seededCategoryId = null;
    }

    // 3) victim fixture user: User row first (CreatorApplication cascades), then auth.
    if (victimId) {
      const id = victimId;
      victimId = null;
      await deleteRows(`User (victim ${id})`, svc.from("User").delete().eq("id", id), errors);
      const { error } = await svc.auth.admin.deleteUser(id);
      if (error && error.status !== 404) errors.push(`auth.deleteUser (victim ${id}): ${error.message}`);
    }

    // 3b) fixture admin (only created by the review tests). BrandApplication rows
    //     cascade on User delete; Notification cascades too, while AuditLog's
    //     userId FK is ON DELETE SET NULL — deleting User first would keep every
    //     audit row alive with userId nulled. Purge both before the User row.
    if (adminId) {
      const id = adminId;
      adminId = null;
      // Clear the review back-reference FIRST: BrandApplication.reviewedById
      // (and CreatorApplication's twin) FK onto User with NO ACTION, and the
      // applicants that carry it are only purged in block 3c below — without
      // this the User delete raises BrandApplication_reviewedById_fkey.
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

    // 3c) extra fixture users created inside review tests (applicants, cap
    //     subjects). Purged even when an inline delete never ran (mid-test fail).
    while (extraUserIds.length) {
      const id = extraUserIds.pop()!;
      await deleteRows(`Notification (extra ${id})`, svc.from("Notification").delete().eq("userId", id), errors);
      await deleteRows(`AuditLog (extra ${id})`, svc.from("AuditLog").delete().eq("userId", id), errors);
      await deleteRows(`BrandApplication (extra ${id})`, svc.from("BrandApplication").delete().eq("userId", id), errors);
      await deleteRows(`CreatorApplication (extra ${id})`, svc.from("CreatorApplication").delete().eq("userId", id), errors);
      await deleteRows(`User (extra ${id})`, svc.from("User").delete().eq("id", id), errors);
      const { error } = await svc.auth.admin.deleteUser(id);
      if (error && error.status !== 404) errors.push(`auth.deleteUser (extra ${id}): ${error.message}`);
    }

    // 4) main e2e user. AuditLog FIRST for the same reason as block 3b: the
    //    submit RPC writes BRAND_APPLICATION_SUBMITTED for this user, and the
    //    User delete would only null it (AuditLog_userId_fkey SET NULL) — leaving
    //    rows no userId-keyed delete can ever find again. Notification cascades
    //    but is purged here too so a failure surfaces loudly. Then the shared
    //    helper, then the gone-check below.
    if (mainUid) {
      await deleteRows(`Notification (main ${mainUid})`, svc.from("Notification").delete().eq("userId", mainUid), errors);
      await deleteRows(`AuditLog (main ${mainUid})`, svc.from("AuditLog").delete().eq("userId", mainUid), errors);
    }
    for (const e of await cleanupE2eUser()) errors.push(`cleanupE2eUser: ${e}`);
    if (mainUid) {
      const { data: row, error: readErr } = await svc.from("User").select("id").eq("id", mainUid).maybeSingle();
      if (readErr) errors.push(`verify User (${mainUid}): ${readErr.message}`);
      else if (row) {
        const { error: retryErr } = await svc.from("User").delete().eq("id", mainUid);
        errors.push(`User (${mainUid}) survived cleanupE2eUser — retry delete ${retryErr ? `failed: ${retryErr.message}` : "succeeded (helper delete was silently broken)"}`);
      }
      const { error: authErr } = await svc.auth.admin.getUserById(mainUid);
      if (authErr && authErr.status !== 404) errors.push(`verify auth user (${mainUid}): ${authErr.message}`);
      else if (!authErr) errors.push(`auth user (${mainUid}) still present after cleanupE2eUser`);
    }

    if (fanOutNotificationIds.size) {
      // Purge the fan-out rows THIS run captured, BY ID (review fix 1): each id
      // belongs to an application row this spec created, so a parallel
      // creator-capability run — and any real applicant's notifications — is
      // unreachable by this filter. The fixture exclusion stays as defense in
      // depth: fixture-owned rows are purged by the userId-keyed blocks above,
      // never here.
      const ids = [...fanOutNotificationIds];
      fanOutNotificationIds.clear();
      const base = svc.from("Notification").delete().in("id", ids);
      const query = fixtureIds.length ? base.not("userId", "in", `(${fixtureIds.join(",")})`) : base;
      await deleteRows("Notification (captured brand_application fan-out, by id)", query, errors);
    }

    if (errors.length) throw new Error(`[cleanup] ${errors.length} error(s):\n- ${errors.join("\n- ")}`);
  });

  test("submit_creator_application_v2 cannot be called for ANOTHER user (IDOR pin)", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const victim = (await service().auth.admin.createUser({
      email: `e2e-victim-${Date.now()}@getnayi.test`, password: "E2e-Pass-1x!", email_confirm: true,
    })).data.user!;
    victimId = victim.id;
    const token = await accessTokenFrom(context);
    const res = await request.post(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/submit_creator_application_v2`,
      {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}`,
                   "Content-Type": "application/json" },
        data: { p_data: { p_user_id: victim.id, p_display_name: "stolen identity" } },
      }
    );
    expect(res.status()).toBeGreaterThanOrEqual(400);           // RED today: succeeds
    const { data } = await service().from("CreatorApplication").select("id").eq("userId", victim.id);
    expect(data ?? []).toHaveLength(0);                         // RED today: a row exists for the victim
  });

  test("save_my_creator_profile allows BRAND with an approved creator application", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    await setUserRole(uid, "BRAND");
    await service().from("CreatorApplication").insert({ userId: uid, displayName: "Conv Creator", status: "APPROVED" });
    // CreatorProfile."categoryId" is NOT NULL in the live schema (the flow's own
    // creatorProfileComplete check requires it too), so the fixture supplies a
    // real category — the requirement under test is the BRAND capability gate.
    const slug = `e2e-cat-${Date.now()}`;
    const { data: category, error: catError } = await service()
      .from("Category")
      .insert({ id: slug, name: "E2E Category", slug })
      .select("id")
      .single();
    if (catError || !category) throw new Error(`Category seed failed: ${catError?.message}`);
    seededCategoryId = category.id;
    const token = await accessTokenFrom(context);
    const res = await request.post(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/save_my_creator_profile`,
      {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}` },
        data: { p_display_name: "Converted Creator", p_category_id: category.id },
      }
    );
    expect(res.ok()).toBe(true);                               // RED today: 403 'Creator role required'
    const { data } = await service().from("CreatorProfile").select("id").eq("userId", uid).maybeSingle();
    expect(data).toBeTruthy();
  });

  test("save_my_creator_profile allows ADMIN role (canonical hasCreatorCapability)", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    await setUserRole(uid, "ADMIN");
    // CreatorProfile."categoryId" is NOT NULL, so the fixture supplies a real
    // category; the requirement under test is the ADMIN capability branch.
    const slug = `e2e-cat-${Date.now()}`;
    const { data: category, error: catError } = await service()
      .from("Category")
      .insert({ id: slug, name: "E2E Category", slug })
      .select("id")
      .single();
    if (catError || !category) throw new Error(`Category seed failed: ${catError?.message}`);
    seededCategoryId = category.id;
    const token = await accessTokenFrom(context);
    const res = await request.post(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/save_my_creator_profile`,
      {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}` },
        data: { p_display_name: "Admin Creator", p_category_id: category.id },
      }
    );
    expect(res.ok()).toBe(true);
    const { data } = await service().from("CreatorProfile").select("id").eq("userId", uid).maybeSingle();
    expect(data).toBeTruthy();
  });

  /** Cookie-authenticated multipart submit to /api/brand/profile (reads request.formData()). */
  async function submitBrandProfile(
    context: import("@playwright/test").BrowserContext,
    request: import("@playwright/test").APIRequestContext,
    body: Record<string, string>
  ) {
    const cookies = await context.cookies();
    const authCookie = cookies.find((c) => c.name.includes("auth-token"));
    return request.post("/api/brand/profile", {
      headers: { cookie: authCookie ? `${authCookie.name}=${authCookie.value}` : "" },
      multipart: body,
    });
  }

  // §14: a brand profile is only meaningful for BRAND accounts; USER/CREATOR/
  // ADMIN must be rejected (ADMIN can never be approved by review_brand_
  // application, so no profile row should exist for any of them).
  for (const role of ["USER", "CREATOR", "ADMIN"] as const) {
    test(`POST /api/brand/profile rejects ${role}`, async ({ context, request }) => {
      await loginAsFreshUser(context);
      const uid = lastE2eUserId()!;
      await setUserRole(uid, role);
      const res = await submitBrandProfile(context, request, {
        brandName: "Squatter Brand",
        category: "beauty",
        website: "https://e2e-sec.test",
      });
      expect(res.status()).toBe(403);
      const { data } = await service().from("BrandProfile").select("id").eq("userId", uid).maybeSingle();
      expect(data).toBeNull();
    });
  }

  test("POST /api/brand/profile accepts BRAND and writes the row", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    await setUserRole(uid, "BRAND");
    const slug = `e2e-cat-${Date.now()}`;
    const { data: category, error: catError } = await service()
      .from("Category")
      .insert({ id: slug, name: "E2E Category", slug })
      .select("id")
      .single();
    if (catError || !category) throw new Error(`Category seed failed: ${catError?.message}`);
    seededCategoryId = category.id;
    const res = await submitBrandProfile(context, request, {
      brandName: `E2E Brand ${Date.now()}`,
      category: slug,
      website: "https://e2e-sec.test",
    });
    expect(res.ok()).toBe(true);
    const { data } = await service().from("BrandProfile").select("id").eq("userId", uid).maybeSingle();
    expect(data).toBeTruthy();
  });

  test("REST submit (cookie auth) keeps role USER and writes notification + audit", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    const res = await restSubmitBrandApplication(context, request, VALID_BRAND_BODY);
    expect(res.status()).toBe(201);

    const svc = service();
    const { data: user, error: userErr } = await svc.from("User").select('role, "onboardingIntent"').eq("id", uid).maybeSingle();
    expect(userErr).toBeNull();
    expect(user?.role).toBe("USER"); // submit never elevates role — review does
    expect(user?.onboardingIntent).toBeNull();

    const { data: apps, error: appErr } = await svc
      .from("BrandApplication").select("id, status").eq("userId", uid);
    expect(appErr).toBeNull();
    expect(apps ?? []).toHaveLength(1);
    expect(apps![0].status).toBe("PENDING");

    // Notification row with data.kind='brand_application' for the applicant
    const { data: notifs, error: notifErr } = await svc
      .from("Notification")
      .select("id, type, data")
      .eq("userId", uid)
      .eq("type", "ACCOUNT_UPDATE");
    expect(notifErr).toBeNull();
    expect((notifs ?? []).some((n) => (n.data as { kind?: string })?.kind === "brand_application")).toBe(true);

    // AuditLog row BRAND_APPLICATION_SUBMITTED
    const { data: audits, error: auditErr } = await svc
      .from("AuditLog")
      .select("id, action, entity")
      .eq("userId", uid)
      .eq("action", "BRAND_APPLICATION_SUBMITTED");
    expect(auditErr).toBeNull();
    expect((audits ?? []).length).toBeGreaterThanOrEqual(1);
  });

  test("review_brand_application is unreachable for anon and normal users", async ({ context, request }) => {
    const svc = service();
    // Seed one PENDING row so a hypothetical authz bypass would have a target.
    const anon = await loginAsFreshUserAsAnon();
    const anonUid = anon.uid;
    const pId = await seedBrandApplication(anonUid, { status: "PENDING" });
    const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/review_brand_application`;
    const payload = { p_id: pId, p_decision: "APPROVE", p_feedback: null, p_admin_user_id: anonUid };

    // anon apikey + no token
    const resAnon = await request.post(url, {
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        "Content-Type": "application/json",
      },
      data: payload,
    });
    expect(resAnon.status()).toBeGreaterThanOrEqual(400);

    // normal user token (EXECUTE revoked from authenticated)
    await loginAsFreshUser(context);
    const token = await accessTokenFrom(context);
    const resUser = await request.post(url, {
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      data: payload,
    });
    expect(resUser.status()).toBeGreaterThanOrEqual(400);

    // Row must be untouched by either call
    const { data: app } = await svc.from("BrandApplication").select("status").eq("id", pId).maybeSingle();
    expect(app?.status).toBe("PENDING");
  });

  test("service-role review APPROVE flips role to BRAND exactly once with audit + notification", async () => {
    const svc = service();
    // Fresh fixture applicant + fixture admin
    const applicant = await svc.auth.admin.createUser({
      email: `e2e-applicant-${Date.now()}@getnayi.test`, password: "E2e-Pass-1x!", email_confirm: true,
    });
    const uid = applicant.data.user!.id;
    extraUserIds.push(uid);
    const adminUser = await svc.auth.admin.createUser({
      email: `e2e-ba-admin-${Date.now()}@getnayi.test`, password: "E2e-Pass-1x!", email_confirm: true,
    });
    adminId = adminUser.data.user!.id;
    await setUserRole(adminId, "ADMIN");

    const pId = await seedBrandApplication(uid, { status: "PENDING" });
    const { data: result, error } = await svc.rpc("review_brand_application", {
      p_id: pId,
      p_decision: "APPROVE",
      p_feedback: null,
      p_admin_user_id: adminId,
    });
    expect(error).toBeNull();
    expect(result).toBeTruthy();

    // Exactly one status change → APPROVED
    const { count: approvedCount, error: countErr } = await svc
      .from("BrandApplication").select("id", { count: "exact", head: true })
      .eq("userId", uid).eq("status", "APPROVED");
    expect(countErr).toBeNull();
    expect(approvedCount).toBe(1);

    // Role flipped to BRAND
    const { data: user } = await svc.from("User").select("role").eq("id", uid).maybeSingle();
    expect(user?.role).toBe("BRAND");

    // AuditLog BRAND_APPLICATION_REVIEWED — exactly one row: spec §17 test 6 is
    // "one status change, one role write", so ≥1 would let a double review pass.
    const { count: auditCount } = await svc
      .from("AuditLog").select("id", { count: "exact", head: true })
      .eq("userId", uid).eq("action", "BRAND_APPLICATION_REVIEWED");
    expect(auditCount).toBe(1);

    // Applicant notification ACCOUNT_UPDATE with data.kind='brand_application'
    const { data: notifs } = await svc
      .from("Notification").select("id, type, data")
      .eq("userId", uid).eq("type", "ACCOUNT_UPDATE");
    expect((notifs ?? []).some((n) => (n.data as { kind?: string })?.kind === "brand_application")).toBe(true);
  });

  test("SUSPENDED applicant: submit blocked and review APPROVE rejected /not eligible/", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    await setUserRole(uid, "SUSPENDED");

    // (a) submit → 4xx (RPC raises 'not eligible')
    const res = await restSubmitBrandApplication(context, request, VALID_BRAND_BODY);
    expect(res.status()).toBeGreaterThanOrEqual(400);
    const body = await res.json().catch(() => ({}));
    expect(JSON.stringify(body)).toMatch(/not eligible/i);

    // (b) seed PENDING for the suspended user → review APPROVE → eligibility deny.
    //     The RPC's exact copy is 'Applicant no longer eligible' (the brief's
    //     /not eligible/ substring never occurs in this message), so pin it verbatim.
    const svc = service();
    const adminUser = await svc.auth.admin.createUser({
      email: `e2e-susp-admin-${Date.now()}@getnayi.test`, password: "E2e-Pass-1x!", email_confirm: true,
    });
    adminId = adminUser.data.user!.id;
    await setUserRole(adminId, "ADMIN");
    const pId = await seedBrandApplication(uid, { status: "PENDING" });
    const { error } = await svc.rpc("review_brand_application", {
      p_id: pId, p_decision: "APPROVE", p_feedback: null, p_admin_user_id: adminId,
    });
    expect(error).toBeTruthy();
    expect(error!.message).toMatch(/Applicant no longer eligible/i);
  });

  test("duplicate submits race to at most one PENDING row (REST + raw insert)", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;

    // (a) two concurrent REST submits → at most one 2xx, exactly one PENDING row
    const [r1, r2] = await Promise.all([
      restSubmitBrandApplication(context, request, VALID_BRAND_BODY),
      restSubmitBrandApplication(context, request, VALID_BRAND_BODY),
    ]);
    const statuses = [r1.status(), r2.status()];
    const okCount = statuses.filter((s) => s >= 200 && s < 300).length;
    expect(okCount).toBeLessThanOrEqual(1);

    const svc = service();
    const { count: pendingCount } = await svc
      .from("BrandApplication").select("id", { count: "exact", head: true })
      .eq("userId", uid).eq("status", "PENDING");
    expect(pendingCount).toBe(1);

    // (b) two raw service-role inserts with identical userId → second fails 23505
    const now = new Date().toISOString();
    const base = {
      userId: uid, status: "PENDING" as const, brandName: "E2E Race Brand",
      website: "https://e2e-race.test", category: "Tech",
      contactEmail: "race@e2e.test", pitch: "Race fixture pitch, ten chars.",
      createdAt: now, updatedAt: now,
    };
    const [i1, i2] = await Promise.all([
      svc.from("BrandApplication").insert({ ...base, id: crypto.randomUUID() }),
      svc.from("BrandApplication").insert({ ...base, id: crypto.randomUUID() }),
    ]);
    const insertErrors = [i1.error, i2.error].filter(Boolean) as { code?: string; message: string }[];
    // The partial unique index (status='PENDING') must reject the loser —
    // unconditional: gating the code pin on insertErrors.length lets a silently
    // non-enforcing index pass the test. (review fix, minor 4)
    expect(insertErrors.length).toBeGreaterThan(0);
    expect(insertErrors[0].code).toBe("23505");
    const { count: finalPending } = await svc
      .from("BrandApplication").select("id", { count: "exact", head: true })
      .eq("userId", uid).eq("status", "PENDING");
    expect(finalPending).toBe(1);
  });

  test("concurrent APPROVE reviews: exactly one wins, second rejected /already/", async () => {
    const svc = service();
    const applicant = await svc.auth.admin.createUser({
      email: `e2e-conc-app-${Date.now()}@getnayi.test`, password: "E2e-Pass-1x!", email_confirm: true,
    });
    const uid = applicant.data.user!.id;
    extraUserIds.push(uid);
    const adminUser = await svc.auth.admin.createUser({
      email: `e2e-conc-admin-${Date.now()}@getnayi.test`, password: "E2e-Pass-1x!", email_confirm: true,
    });
    adminId = adminUser.data.user!.id;
    await setUserRole(adminId, "ADMIN");
    const pId = await seedBrandApplication(uid, { status: "PENDING" });

    const review = () =>
      svc.rpc("review_brand_application", {
        p_id: pId, p_decision: "APPROVE", p_feedback: null, p_admin_user_id: adminId!,
      });
    // supabase-js resolves { data, error } instead of throwing, so both calls
    // settle "fulfilled" — the loser carries error.message, not a rejection.
    const settled = await Promise.all([review(), review()]);
    const outcomes = settled.map((r) => ({ ok: !r.error, message: r.error?.message ?? "" }));
    const winners = outcomes.filter((o) => o.ok);
    const losers = outcomes.filter((o) => !o.ok);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);
    expect(losers[0].message).toMatch(/already/i);

    // Role written once (still BRAND, not double-applied), exactly one APPROVED row
    const { data: user } = await svc.from("User").select("role").eq("id", uid).maybeSingle();
    expect(user?.role).toBe("BRAND");
    const { count: approvedCount } = await svc
      .from("BrandApplication").select("id", { count: "exact", head: true })
      .eq("userId", uid).eq("status", "APPROVED");
    expect(approvedCount).toBe(1);
    // A hypothetical double role-write needs a second review audit row, so pin
    // the head-count too — role === 'BRAND' alone cannot distinguish 1 write from 2.
    const { count: reviewAuditCount } = await svc
      .from("AuditLog").select("id", { count: "exact", head: true })
      .eq("userId", uid).eq("action", "BRAND_APPLICATION_REVIEWED");
    expect(reviewAuditCount).toBe(1);
  });

  test("cross-user IDOR, reject-without-feedback, reapply-after-reject, and 30-day cap", async ({ context, request }) => {
    const svc = service();

    // (a) cross-user REST submit: p_user_id is bound to the cookie session — a
    //     victim's userId in the body must be rejected, victim gets no row.
    const victim = (await svc.auth.admin.createUser({
      email: `e2e-xuser-${Date.now()}@getnayi.test`, password: "E2e-Pass-1x!", email_confirm: true,
    })).data.user!;
    victimId = victim.id;
    await loginAsFreshUser(context);
    const cookies = await context.cookies();
    const authCookie = cookies.find((c) => c.name.includes("auth-token"));
    const resIdor = await request.post(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/submit_brand_application`,
      {
        headers: {
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          Authorization: `Bearer ${(await accessTokenFrom(context))}`,
          "Content-Type": "application/json",
        },
        data: {
          p_user_id: victim.id, p_brand_name: "Stolen Brand",
          p_website: "https://stolen.test", p_category: "Tech",
          p_contact_email: "stolen@e2e.test", p_pitch: "Stolen identity fixture pitch.",
        },
      }
    );
    expect(resIdor.status()).toBeGreaterThanOrEqual(400);
    const { data: victimApps } = await svc.from("BrandApplication").select("id").eq("userId", victim.id);
    expect(victimApps ?? []).toHaveLength(0);

    // (b) reject-without-feedback → /Feedback is required/
    const adminUser = await svc.auth.admin.createUser({
      email: `e2e-rjf-admin-${Date.now()}@getnayi.test`, password: "E2e-Pass-1x!", email_confirm: true,
    });
    adminId = adminUser.data.user!.id;
    await setUserRole(adminId, "ADMIN");
    const rjfUid = lastE2eUserId()!;
    const rjfId = await seedBrandApplication(rjfUid, { status: "PENDING" });
    const { error: rejectErr } = await svc.rpc("review_brand_application", {
      p_id: rjfId, p_decision: "REJECT", p_feedback: "  ", p_admin_user_id: adminId,
    });
    expect(rejectErr).toBeTruthy();
    expect(rejectErr!.message).toMatch(/Feedback is required/i);

    // (c) reapply after REJECTED → new PENDING row allowed
    await svc.from("BrandApplication").update({ status: "REJECTED", rejectionReason: "fixture" })
      .eq("id", rjfId);
    const resReapply = await restSubmitBrandApplication(context, request, {
      ...VALID_BRAND_BODY, brandName: "E2E Reapply Brand",
    });
    expect(resReapply.status()).toBe(201);
    const { count: reapplyPending } = await svc
      .from("BrandApplication").select("id", { count: "exact", head: true })
      .eq("userId", rjfUid).eq("status", "PENDING");
    expect(reapplyPending).toBe(1);

    // (d) cap: dedicated user, own session (the REST route binds p_user_id to
    //     the cookie), exactly 3 rows within 30 days → 4th submit 4xx
    //     /limit reached.*after YYYY-MM-DD/. Back-date 0–29 days so all three
    //     fall inside the rolling window.
    const capEmail = `e2e-cap-${Date.now()}@getnayi.test`;
    const capPassword = `E2e-Pass-${Math.random().toString(36).slice(2, 14)}1`;
    const capUser = await svc.auth.admin.createUser({
      email: capEmail, password: capPassword, email_confirm: true,
    });
    const capUid = capUser.data.user!.id;
    extraUserIds.push(capUid);
    for (let i = 0; i < 3; i++) {
      await seedBrandApplication(capUid, {
        status: i === 2 ? "REJECTED" : "APPROVED",
        rejectionReason: i === 2 ? "fixture cap" : null,
        createdAt: new Date(Date.now() - i * 86_400_000).toISOString(),
      });
    }
    const { installSessionCookie } = await import("./helpers");
    await installSessionCookie(context, capEmail, capPassword);
    const resCap = await restSubmitBrandApplication(context, request, {
      ...VALID_BRAND_BODY, brandName: "E2E Cap Brand",
    });
    expect(resCap.status()).toBeGreaterThanOrEqual(400);
    const capBody = await resCap.text();
    expect(capBody).toMatch(/limit reached.*after \d{4}-\d{2}-\d{2}/i);
  });
});

/** Creates an un-onboarded fixture user WITHOUT installing a session (for anon-token tests). */
async function loginAsFreshUserAsAnon(): Promise<{ uid: string }> {
  const svc = service();
  const { data, error } = await svc.auth.admin.createUser({
    email: `e2e-anon-${Date.now()}@getnayi.test`, password: "E2e-Pass-1x!", email_confirm: true,
  });
  if (error || !data.user) throw new Error(`anon createUser failed: ${error?.message}`);
  // Track via the shared afterEach victim slot so cleanup runs
  victimId = data.user.id;
  return { uid: data.user.id };
}
