import { expect, test } from "@playwright/test";
import { service } from "./helpers";

/**
 * End-to-end contract for the CMS write→read path:
 *   admin draft + publish (via the same SECURITY DEFINER RPC the admin UI uses)
 *   → public GET /api/content returns the published value
 *   → restore original value so the test never leaves the DB dirty.
 *
 * Fails loudly when Supabase service-role env is absent; skips only when the
 * CMS row itself is missing (a content question, not a broken pipeline).
 */

const KEY = "ui.back_label";
// Valid admin actor (legal_require_admin) — same as used in the admin API.
const EDITOR_ID = "e753030b-fe2b-49d6-9714-03eec5129ea7";

test.describe("CMS publish → public read (e2e)", () => {
  test.describe.configure({ timeout: 60_000 });

  test("publishing a draft value is visible on /api/content, then restores", async ({ request }) => {
    // Missing service-role env is a hard failure: the suite is expected to run
    // against a development database with the env present (service() throws).
    const admin = service();

    const { data: row } = await (admin.from("cms_content") as any)
      .select("id, published_value")
      .eq("key", KEY)
      .maybeSingle();

    test.skip(!row, `cms_content row for "${KEY}" missing`);
    const contentId = row.id as string;
    const original = row.published_value as string;

    const marker = `Back [e2e-${Date.now()}]`;
    const restore = async () => {
      await (admin.from("cms_content") as any).update({ draft_value: original }).eq("id", contentId);
      await (admin.rpc as any)("publish_cms_content", {
        p_content_id: contentId,
        p_editor_id: EDITOR_ID,
        p_change_summary: "e2e restore",
      });
    };

    try {
      await (admin.from("cms_content") as any).update({ draft_value: marker }).eq("id", contentId);
      const pub = await (admin.rpc as any)("publish_cms_content", {
        p_content_id: contentId,
        p_editor_id: EDITOR_ID,
        p_change_summary: "e2e test publish",
      });
      expect(pub.error).toBeNull();

      const res = await request.get(`/api/content?keys=${encodeURIComponent(KEY)}`);
      expect(res.status()).toBe(200);
      const body = (await res.json()) as { entries?: Record<string, string> };
      expect(body.entries?.[KEY]).toBe(marker);
    } finally {
      await restore().catch(() => {});
    }
  });
});
