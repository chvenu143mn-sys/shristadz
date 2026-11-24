import { join } from "path";
import type { BrowserContext, Page } from "@playwright/test";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { config as loadEnv } from "dotenv";

const SUPABASE_HOST = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host
  : "placeholder.supabase.co";

function base64url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

let lastCreatedUserId: string | null = null;

/**
 * Creates a disposable Supabase user via the service-role API, signs it in, and
 * installs the real session as a supabase-ssr cookie on the browser context.
 *
 * Unlike mockSupabaseSession (localStorage only), this gives SSR a verified user
 * too. The fresh user follows nobody, so /feed?tab=following renders an
 * empty SSR feed — which forces the client's personalized /api/feed refetch and
 * lets tests exercise the real client-side loading/error paths.
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env.local.
 */
export async function installSessionCookie(
  context: BrowserContext,
  email: string,
  password: string,
  baseUrl = "http://localhost:3000"
): Promise<void> {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("installSessionCookie requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }
  const admin = createServiceClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: signIn, error: signInError } = await admin.auth.signInWithPassword({ email, password });
  if (signInError || !signIn.session) throw new Error(`signIn failed: ${signInError?.message}`);

  const projectRef = new URL(url).hostname.split(".")[0];
  const cookieName = `sb-${projectRef}-auth-token`;
  const cookieValue = `base64-${base64url(JSON.stringify(signIn.session))}`;

  await context.addCookies([{ name: cookieName, value: cookieValue, url: baseUrl, sameSite: "Lax" }]);
}

type AdminClient = ReturnType<typeof createServiceClient>;

async function setOnboarded(admin: AdminClient, userId: string): Promise<void> {
  await admin
    .from("User")
    // @ts-expect-error no Database generic on the service client, so row payloads resolve to never
    .update({ onboardingCompletedAt: new Date().toISOString(), onboardingStep: "DONE" })
    .eq("id", userId);
}

/**
 * Flip an already-created user past the onboarding gate. Specs that build their own
 * user (rather than via loginAsFreshUser) need this before any protected route:
 * handle_new_user() leaves onboardingCompletedAt NULL, which the flow resolver turns
 * into ONBOARDING_REQUIRED and every protected page then bounces to /onboarding.
 */
export async function markOnboarded(userId: string): Promise<void> {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return;
  try {
    const admin = createServiceClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // @ts-expect-error an untyped client is not assignable to the AdminClient alias
    await setOnboarded(admin, userId);
  } catch {
    // The credential guard above already returns early, so a failed seed degrades the downstream assertion instead of throwing here.
  }
}

export function lastE2eUserId(): string | null {
  return lastCreatedUserId;
}

/**
 * Seeds one unread Notification for the user so the nav badge has real data.
 * The unread-count RPC only runs when hasSessionCookie() sees a session —
 * either a readable sb-* cookie or the middleware's non-HttpOnly gn_authed
 * marker — so a visible badge pins that whole chain (review finding I1).
 */
export async function seedUnreadNotification(userId: string): Promise<void> {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return;
  try {
    const admin = createServiceClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await admin.from("Notification").insert({
      id: crypto.randomUUID(),
      userId,
      type: "SECURITY",
      title: "E2E badge seed",
      body: "Unread notification used by nav badge e2e assertions.",
      isRead: false,
      data: {},
    });
  } catch {
    // Without credentials the helper is a no-op above, so a failed insert degrades the badge assertion rather than aborting the suite.
  }
}

export async function setUserRole(userId: string, role: "USER" | "CREATOR" | "BRAND" | "ADMIN"): Promise<void> {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return;
  try {
    const admin = createServiceClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await admin.from("User").update({ role }).eq("id", userId);
  } catch {
    // Same credential guard as above: a failed role grant leaves the user at the default role for the spec to observe.
  }
}

export async function loginAsFreshUser(context: BrowserContext, baseUrl = "http://localhost:3000"): Promise<void> {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("loginAsFreshUser requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }

  const admin = createServiceClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const email = `e2e-feed-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@getnayi.test`;
  const password = `E2e-Pass-${Math.random().toString(36).slice(2, 14)}1`;

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`E2E createUser failed: ${error?.message}`);
  lastCreatedUserId = data.user.id;

  // handle_new_user() creates the profile row, so if it is missing the trigger
  // is gone and every downstream failure would be misleading — fail loudly here.
  const { data: profile } = await admin.from("User").select("id").eq("id", data.user.id).maybeSingle();
  if (!profile) {
    throw new Error("E2E createUser produced no User row (on_auth_user_created / handle_new_user trigger missing)");
  }

  // The profile row is created with onboardingCompletedAt = NULL, which the flow
  // resolver turns into ONBOARDING_REQUIRED — every protected route then bounces
  // to /onboarding. These specs want a normal, fully-onboarded user, so complete
  // onboarding here (the same grandfathering migration 202609230001 applies to
  // pre-existing accounts). Specs that test the gate itself must use
  // installSessionCookie(), which deliberately leaves onboarding incomplete.
  // @ts-expect-error an untyped client is not assignable to the AdminClient alias
  await setOnboarded(admin, data.user.id);

  const { data: signIn, error: signInError } = await admin.auth.signInWithPassword({ email, password });
  if (signInError || !signIn.session) throw new Error(`E2E signIn failed: ${signInError?.message}`);

  const projectRef = new URL(url).hostname.split(".")[0];
  const cookieName = `sb-${projectRef}-auth-token`;
  const cookieValue = `base64-${base64url(JSON.stringify(signIn.session))}`;

  await context.addCookies([{ name: cookieName, value: cookieValue, url: baseUrl, sameSite: "Lax" }]);
}

/**
 * Purges the last fixture user this module created (app row, audit/usage rows,
 * then auth). Returns the collected errors instead of swallowing them: callers
 * with an afterEach error collector (brand-application, creator-capability)
 * fold them into their final throw; the rest at least get the loud
 * console.error below. A silent AuditLog/UsageCounter failure would re-create
 * exactly the null-attribution residue this purge exists to eliminate.
 * (review fix 2)
 */
export async function cleanupE2eUser(): Promise<string[]> {
  const userId = lastCreatedUserId;
  lastCreatedUserId = null;
  const errors: string[] = [];
  if (!userId) return errors;
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    const msg = `cleanupE2eUser: env missing (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) — purge of ${userId} skipped`;
    console.error(`[cleanup] ${msg}`);
    return [msg];
  }
  try {
    const admin = createServiceClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // Purge the app row too. Deleting only auth.users leaves an orphaned profile
    // whose username stays reserved forever and which still shows up in every
    // user count (observed: 78 orphaned rows from earlier runs of this suite).
    // AuditLog + UsageCounter BEFORE the User row: AuditLog's userId FK is
    // ON DELETE SET NULL (the audit row survives with userId nulled —
    // unattributable and unreachable by any later userId-keyed delete, which is
    // how 9 dangling BRAND_APPLICATION_SUBMITTED rows accumulated), and
    // UsageCounter has no FK at all, so it would orphan outright. Notification
    // and BrandApplication CASCADE, so they need no pass here.
    const { error: auditErr } = await admin.from("AuditLog").delete().eq("userId", userId);
    if (auditErr) errors.push(`AuditLog (userId=${userId}): ${auditErr.message}`);
    const { error: counterErr } = await admin.from("UsageCounter").delete().eq("userId", userId);
    if (counterErr) errors.push(`UsageCounter (userId=${userId}): ${counterErr.message}`);
    const { error: userErr } = await admin.from("User").delete().eq("id", userId);
    if (userErr) errors.push(`User (${userId}): ${userErr.message}`);
    const { error: authErr } = await admin.auth.admin.deleteUser(userId);
    if (authErr && authErr.status !== 404) errors.push(`auth.deleteUser (${userId}): ${authErr.message}`);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }
  if (errors.length) console.error(`[cleanup] cleanupE2eUser ${userId} failed (${errors.length}):\n- ${errors.join("\n- ")}`);
  return errors;
}

/** Service-role client for specs that seed or verify rows directly (fail loudly when env is missing). */
export function service(): AdminClient {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("service() requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }
  return createServiceClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Real Supabase access token for the signed-in user behind a browser context —
 * for calling the Supabase REST API directly (RLS-as-the-user tests).
 */
export async function accessTokenFrom(context: BrowserContext): Promise<string> {
  const cookies = await context.cookies();
  const cookie = cookies.find((c) => c.name.includes("auth-token"));
  if (!cookie) throw new Error("accessTokenFrom: no auth cookie on the context");
  // supabase-ssr cookie value = "base64-" + base64url(JSON.stringify(session)) — see installSessionCookie
  return JSON.parse(Buffer.from(cookie.value.replace(/^base64-/, ""), "base64url").toString("utf8")).access_token;
}

/**
 * Seeds the BrandProfile row the deal self-posting gate requires
 * (brand_profile_complete = BrandProfile row with a non-blank "brandName").
 * "categoryId" is NOT NULL in the live schema (V2 discovery) and id has no
 * default, so the fixture supplies both — referencing an EXISTING Category row
 * (never creating one), which keeps FK-ordered cleanup at Deal → BrandProfile →
 * user with no Category teardown to get wrong. createdAt/updatedAt are supplied
 * explicitly too: the live insert rejects a NULL updatedAt (observed NOT NULL
 * violation), so at least that column has no default despite V2's read.
 */
export async function seedBrandProfile(userId: string, brandName = "E2E Brand"): Promise<void> {
  const admin = service();
  const { data: category, error: categoryError } = await admin
    .from("Category")
    .select("id")
    .limit(1)
    .maybeSingle();
  if (categoryError) {
    throw new Error(`seedBrandProfile: Category lookup failed: ${categoryError.message}`);
  }
  if (!category) {
    throw new Error("seedBrandProfile: no Category row to reference (BrandProfile.categoryId is NOT NULL)");
  }
  const now = new Date().toISOString();
  const { error } = await admin.from("BrandProfile").insert({
    // @ts-expect-error no Database generic, so column keys are not checked
    id: crypto.randomUUID(),
    userId,
    brandName,
    // @ts-expect-error no Database generic, so category resolves to never
    categoryId: category.id,
    createdAt: now,
    updatedAt: now,
  });
  if (error) throw new Error(`seedBrandProfile: BrandProfile insert failed: ${error.message}`);
}

/**
 * Ensures the default DealCategory row the deal route hardcodes exists.
 *
 * POST /api/deals/new falls back to DEFAULT_CATEGORY_SLUG = "main" when the
 * request carries no category, and reserve_deal_post() resolves that slug
 * against DealCategory with `isActive = true`. The table is admin-managed
 * (apps/admin /deal-categories) and ships EMPTY, so on a fresh database every
 * deal post is answered 403 DEAL_LIMIT_REACHED — indistinguishable from a real
 * quota exhaustion. Idempotent: safe to call before every deal fixture.
 */
export async function ensureDealCategory(slug = "main", name = "Main"): Promise<void> {
  const admin = service();
  const { data: existing, error: readErr } = await admin
    .from("DealCategory")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (readErr) throw new Error(`ensureDealCategory: lookup failed: ${readErr.message}`);
  if (existing) return;

  const { error } = await admin.from("DealCategory").insert({
    // @ts-expect-error no Database generic on the service client, so the insert values resolve to never[]
    id: crypto.randomUUID(),
    name,
    slug,
    slotCount: 10,
    isActive: true,
  });
  if (error) throw new Error(`ensureDealCategory: insert failed: ${error.message}`);
}

/**
 * Seeds a BrandApplication row directly via service-role. The submit RPC enforces
 * its own validation/cap/duplicate rules; fixtures that need a row in a specific
 * state (PENDING, REJECTED+reason, createdAt back-dated for the 30-day cap) use
 * this instead of driving the REST route. Loud .error checks — a silent insert
 * failure would surface later as a confusing assertion miss.
 */
export async function seedBrandApplication(
  userId: string,
  overrides: Partial<{
    status: "PENDING" | "APPROVED" | "REJECTED";
    brandName: string;
    website: string | null;
    category: string | null;
    contactEmail: string;
    pitch: string | null;
    rejectionReason: string | null;
    reviewedById: string | null;
    reviewedAt: string | null;
    createdAt: string;
  }> = {}
): Promise<string> {
  const admin = service();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const status = overrides.status ?? "PENDING";
  const { error } = await admin.from("BrandApplication").insert({
    // @ts-expect-error no Database generic, so column keys are not checked
    id,
    userId,
    status,
    brandName: overrides.brandName ?? "E2E Brand",
    website: overrides.website ?? "https://e2e-brand.test",
    category: overrides.category ?? "E2E Category",
    contactEmail: overrides.contactEmail ?? "brand@e2e.test",
    pitch: overrides.pitch ?? "E2E fixture pitch for brand application.",
    rejectionReason: overrides.rejectionReason ?? (status === "REJECTED" ? "E2E fixture rejection" : null),
    reviewedById: overrides.reviewedById ?? null,
    reviewedAt: overrides.reviewedAt ?? null,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.createdAt ?? now,
  });
  if (error) throw new Error(`seedBrandApplication: insert failed: ${error.message}`);
  return id;
}

/**
 * Seeds a CreatorApplication row directly via service-role. status is a required
 * positional arg (PENDING / REVIEW / APPROVED / REJECTED) so callers cannot
 * forget the state they meant to pin. Loud .error check, same rationale as
 * seedBrandApplication.
 */
export async function seedCreatorApplication(
  userId: string,
  status: "PENDING" | "REVIEW" | "APPROVED" | "REJECTED",
  overrides: Partial<{
    displayName: string;
    categoryId: string | null;
    rejectionReason: string | null;
    reviewedById: string | null;
    reviewedAt: string | null;
    createdAt: string;
  }> = {}
): Promise<string> {
  const admin = service();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const { error } = await admin.from("CreatorApplication").insert({
    // @ts-expect-error no Database generic, so column keys are not checked
    id,
    userId,
    status,
    displayName: overrides.displayName ?? "E2E Creator",
    categoryId: overrides.categoryId ?? null,
    rejectionReason: overrides.rejectionReason ?? null,
    reviewedById: overrides.reviewedById ?? null,
    reviewedAt: overrides.reviewedAt ?? null,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.createdAt ?? now,
  });
  if (error) throw new Error(`seedCreatorApplication: insert failed: ${error.message}`);
  return id;
}

export type FeedFixture = { creatorId: string; videoIds: string[] };

// Bunny GUIDs already transcoded in this library (the same pool
// scripts/seed-dev-videos.js publishes) — the stream zone's referer allowlist
// covers localhost:3000, so the e2e browser can load them rather than mount a
// dead src.
const FEED_FIXTURE_GUIDS = [
  "5e55f881-9470-4c2d-b655-fdcd1317b94b",
  "4634e7a4-a6df-4855-86f1-d473371c947b",
  "b10f858e-1be3-4601-b103-aa05d5e251b6",
  "dece3860-894a-4211-bc15-f775c6a41b25",
];

/**
 * Drops the shared guest-feed cache that /api/feed writes — key shape
 * `feed:anon:<limit>:<tab>:<category>` (src/features/feed/loadFeed.ts →
 * src/lib/redis.ts, 60s TTL). Guest *page* renders bypass it (the feed page
 * passes skipAuth, which forces isAnonFeed false), but the /api/feed probe in
 * feed.spec.ts does not: any guest /api/feed hit from an earlier spec can pin
 * an empty feed for a full minute after the seed, which is exactly the state
 * the data-dependent guards skip on. No-op when Upstash is not configured —
 * cachedJson is then a passthrough, so there is nothing to drop.
 */
async function clearAnonFeedCache(): Promise<void> {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return;
  try {
    const post = async (commands: unknown[][]): Promise<unknown[]> => {
      const res = await fetch(`${url}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(commands),
        signal: AbortSignal.timeout(2000),
      });
      if (!res.ok) throw new Error(`pipeline responded ${res.status}`);
      return ((await res.json()) as Array<{ result: unknown }>).map((row) => row.result);
    };
    const [keys] = await post([["KEYS", "feed:anon:*"]]);
    if (!Array.isArray(keys)) return;
    const targets = keys.filter((key): key is string => typeof key === "string" && key.length > 0);
    if (targets.length === 0) return;
    await post(targets.map((key) => ["DEL", key]));
  } catch {
    // Best-effort: a failed bust only leaves an empty pre-seed read cached until
    // its 60s TTL lapses — the guards then skip, i.e. the suite degrades to the
    // exact behaviour it has today rather than to a failure.
  }
}

/**
 * Seeds a dedicated fixture creator plus `count` PUBLISHED videos so the three
 * data-dependent guards in feed.spec.ts (deep-link resolution, windowed player,
 * first-slide priority) execute instead of self-skipping on an empty database
 * — TODO-019.
 *
 * The insert mirrors scripts/seed-dev-videos.js rather than calling
 * publish_video(), which always writes status 'PENDING' and demands a live
 * VideoUpload session; flipping moderation state is service-role-only
 * (tr_video_status_protect), so a fixture has to insert as service role with
 * status already 'PUBLISHED'. Ids and the creator handle both carry an "e2e"
 * marker so src/app/sitemap.ts's fixture guard keeps them out of the sitemap
 * even if this ever runs against the wrong database.
 *
 * Throws on failure (same contract as the seed helpers above); callers that
 * must not fail their suite catch the error and keep their skip guard.
 */
export async function seedFeedVideos(count = 3): Promise<FeedFixture> {
  const admin = service();
  const { data: category, error: categoryError } = await admin
    .from("Category")
    .select("id")
    .limit(1)
    .maybeSingle();
  if (categoryError) throw new Error(`seedFeedVideos: Category lookup failed: ${categoryError.message}`);
  if (!category) throw new Error("seedFeedVideos: no Category row to reference (Video.categoryId)");

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: `e2efeed-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@getnayi.test`,
    password: `E2e-Pass-${Math.random().toString(36).slice(2, 14)}1`,
    email_confirm: true,
  });
  if (createError || !created.user) throw new Error(`seedFeedVideos: createUser failed: ${createError?.message}`);
  const creatorId = created.user.id;

  // handle_new_user() writes only the core columns, while video_visibility_ok()
  // gates a guest feed on isPrivateAccount = false and videoVisibility =
  // 'everyone' — pin both instead of trusting column defaults.
  const { error: privacyError } = await admin
    .from("User")
    // @ts-expect-error no Database generic on the service client, so row payloads resolve to never
    .update({ isPrivateAccount: false, videoVisibility: "everyone" })
    .eq("id", creatorId);
  if (privacyError) {
    await cleanupFeedFixture({ creatorId, videoIds: [] });
    throw new Error(`seedFeedVideos: creator privacy seed failed: ${privacyError.message}`);
  }

  const now = Date.now();
  const videoIds: string[] = [];
  for (let i = 0; i < count; i++) {
    const id = `e2e-feed-${crypto.randomUUID()}`;
    const guid = FEED_FIXTURE_GUIDS[i % FEED_FIXTURE_GUIDS.length];
    const { error } = await admin.from("Video").insert({
      // @ts-expect-error no Database generic, so column keys are not checked
      id,
      creatorId,
      title: `[TEST] feed fixture ${i + 1}`,
      description: "Seeded by helpers.seedFeedVideos() so the feed e2e guards have data (TODO-019).",
      videoUrl: `https://vz-4d93701c-b4b.b-cdn.net/${guid}/playlist.m3u8`,
      thumbnailUrl: `https://vz-4d93701c-b4b.b-cdn.net/${guid}/thumbnail.jpg`,
      duration: 48,
      status: "PUBLISHED",
      contentType: "REVIEW",
      // @ts-expect-error no Database generic, so category resolves to never
      categoryId: category.id,
      viewCount: 100 + i * 37,
      likeCount: 0,
      commentCount: 0,
      saveCount: 0,
      shareCount: 0,
      createdAt: new Date(now - (i + 1) * 30 * 60 * 1000).toISOString(),
      updatedAt: new Date(now).toISOString(),
    });
    if (error) {
      await cleanupFeedFixture({ creatorId, videoIds });
      throw new Error(`seedFeedVideos: Video insert failed: ${error.message}`);
    }
    videoIds.push(id);
  }

  await clearAnonFeedCache();
  return { creatorId, videoIds };
}

/**
 * Removes a seedFeedVideos() fixture FK-first (Video → AuditLog/UsageCounter →
 * User → auth) and clears the guest-feed cache again, so a later spec cannot
 * read the deleted rows back out of it. Returns the collected errors instead of
 * swallowing them, and never throws — afterAll must always be able to finish.
 */
export async function cleanupFeedFixture(fixture: FeedFixture): Promise<string[]> {
  const errors: string[] = [];
  let admin: AdminClient;
  try {
    admin = service();
  } catch (err) {
    return [`cleanupFeedFixture: ${err instanceof Error ? err.message : String(err)}`];
  }
  const del = async (scope: string, query: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await query;
    if (error) errors.push(`${scope}: ${error.message}`);
  };
  if (fixture.videoIds.length) await del("Video", admin.from("Video").delete().in("id", fixture.videoIds));
  await del("AuditLog", admin.from("AuditLog").delete().eq("userId", fixture.creatorId));
  await del("UsageCounter", admin.from("UsageCounter").delete().eq("userId", fixture.creatorId));
  await del("User", admin.from("User").delete().eq("id", fixture.creatorId));
  const { error: authErr } = await admin.auth.admin.deleteUser(fixture.creatorId);
  if (authErr && authErr.status !== 404) errors.push(`auth.deleteUser (${fixture.creatorId}): ${authErr.message}`);
  await clearAnonFeedCache();
  if (errors.length) console.error(`[cleanup] cleanupFeedFixture ${fixture.creatorId} failed (${errors.length}):\n- ${errors.join("\n- ")}`);
  return errors;
}

export function buildMockJwt(overrides: Record<string, unknown> = {}): string {
  const enc = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");
  const header = enc({ alg: "HS256", typ: "JWT" });
  const payload = enc({
    aud: "authenticated",
    role: "authenticated",
    exp: 1999999999,
    iat: Math.floor(Date.now() / 1000),
    sub: "test-user-id",
    email: "tester@getnayi.com",
    ...overrides,
  });
  return `${header}.${payload}.mock-signature`;
}

/**
 * Injects a fake Supabase session into localStorage so browser-side auth reads a signed-in user.
 * Server-side (SSR) auth is unaffected — it still sees a real guest, so the feed/video pages keep
 * their server-rendered guest state. Only use for client-side-only flows.
 */
export async function mockSupabaseSession(page: Page, overrides: Record<string, unknown> = {}) {
  const token = buildMockJwt(overrides);
  await page.addInitScript(
    ({ host, token }) => {
      const session = {
        access_token: token,
        token_type: "bearer",
        expires_in: 3600,
        expires_at: 1999999999,
        refresh_token: "mock-refresh-token",
        user: {
          id: "test-user-id",
          email: "tester@getnayi.com",
          user_metadata: { username: "tester" },
        },
      };
      localStorage.setItem(`sb-${host}-auth-token`, JSON.stringify(session));
      localStorage.setItem("sb-placeholder.supabase.co-auth-token", JSON.stringify(session));
    },
    { host: SUPABASE_HOST, token }
  );
}
