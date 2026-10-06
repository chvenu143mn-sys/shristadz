import { expect, test } from "@playwright/test";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { config as loadEnv } from "dotenv";
import { join } from "path";
import { loginAsFreshUser, cleanupE2eUser, lastE2eUserId, setUserRole } from "./helpers";

function service() {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  return createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } });
}

async function accessTokenFrom(context: any): Promise<string> {
  const cookies = await context.cookies();
  const cookie = cookies.find((c: any) => c.name.includes("auth-token"));
  if (!cookie) throw new Error("no auth cookie");
  // supabase-ssr cookie value = "base64-" + base64url(JSON.stringify(session)) — see helpers.ts:47
  return JSON.parse(Buffer.from(cookie.value.replace(/^base64-/, ""), "base64url").toString("utf8")).access_token;
}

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

    // 1) CreatorProfile first: its FKs on "userId"/"categoryId" block both the
    //    Category delete below and cleanupE2eUser()'s User-row delete.
    if (mainUid) {
      await deleteRows(`CreatorProfile (main ${mainUid})`, svc.from("CreatorProfile").delete().eq("userId", mainUid), errors);
    }
    if (victimId) {
      await deleteRows(`CreatorProfile (victim ${victimId})`, svc.from("CreatorProfile").delete().eq("userId", victimId), errors);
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

    // 4) main e2e user via the shared helper (which swallows its own failures),
    //    then verify it is really gone — exact errors, no silence.
    await cleanupE2eUser();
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

    if (errors.length) throw new Error(`[cleanup] ${errors.length} error(s):\n- ${errors.join("\n- ")}`);
  });

  test("submit_creator_application cannot be called for ANOTHER user (IDOR fix)", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const victim = (await service().auth.admin.createUser({
      email: `e2e-victim-${Date.now()}@getnayi.test`, password: "E2e-Pass-1x!", email_confirm: true,
    })).data.user!;
    victimId = victim.id;
    const token = await accessTokenFrom(context);
    const res = await request.post(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/submit_creator_application`,
      {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}`,
                   "Content-Type": "application/json" },
        data: { p_user_id: victim.id, p_display_name: "stolen identity" },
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
});
