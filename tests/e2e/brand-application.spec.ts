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

let victimId: string | null = null;

test.describe("Application RPC authorization", () => {
  test.describe.configure({ timeout: 60_000 });
  test.afterEach(async () => {
    if (victimId) {
      const id = victimId;
      victimId = null;
      try {
        await service().from("User").delete().eq("id", id);
        await service().auth.admin.deleteUser(id);
      } catch {}
    }
    await cleanupE2eUser();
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
    const token = await accessTokenFrom(context);
    const res = await request.post(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/save_my_creator_profile`,
      {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}` },
        data: { p_display_name: "Converted Creator" },
      }
    );
    expect(res.ok()).toBe(true);                               // RED today: 403 'Creator role required'
    const { data } = await service().from("CreatorProfile").select("id").eq("userId", uid).maybeSingle();
    expect(data).toBeTruthy();
  });
});
