import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string; email: string },
  rpcResult: { data: [{ applicationId: "a1" }], error: null } as {
    data: unknown;
    error: { message: string } | null;
  },
  rpcCalls: [] as { name: string; args: Record<string, unknown> }[],
  userRow: { birthDate: null } as { birthDate: string | null } | null,
}));

vi.mock("@/lib/session", () => ({ getCurrentUser: async () => mocks.user }));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "1.2.3.4",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: (_ms: number, msg: string) =>
    new Response(JSON.stringify({ error: { message: msg } }), { status: 429 }),
  SIGNUP: { limit: 3, windowMs: 60_000 },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      mocks.rpcCalls.push({ name, args });
      return mocks.rpcResult;
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: mocks.userRow, error: null }) }),
      }),
    }),
  }),
}));

function post(body: Record<string, unknown>) {
  return POST(
    new Request("http://localhost/api/creator/application", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

const MINIMAL = {
  displayName: "Priya Creates",
  tagline: "Beauty reviews",
};

describe("POST /api/creator/application — validation", () => {
  beforeEach(() => {
    mocks.user = { id: "u1", email: "creator@example.com" };
    mocks.rpcCalls = [];
    mocks.rpcResult = { data: [{ applicationId: "a1" }], error: null };
  });

  it("401s without a session", async () => {
    mocks.user = null;
    const res = await post(MINIMAL);
    expect(res.status).toBe(401);
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("400s on invalid audienceSize", async () => {
    const res = await post({ ...MINIMAL, audienceSize: "1billion" });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error.code).toBe("VALIDATION");
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("400s on an unlisted content format", async () => {
    const res = await post({ ...MINIMAL, contentFormats: ["meme"] });
    expect(res.status).toBe(400);
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("400s on an unlisted content language", async () => {
    const res = await post({ ...MINIMAL, contentLanguages: ["klingon"] });
    expect(res.status).toBe(400);
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("400s on an unlisted publish frequency", async () => {
    const res = await post({ ...MINIMAL, publishFrequency: "hourly" });
    expect(res.status).toBe(400);
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("400s when a free-text field exceeds its cap", async () => {
    const res = await post({ ...MINIMAL, motivation: "x".repeat(501) });
    expect(res.status).toBe(400);
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("accepts an old-style submission (back-compat): only original fields", async () => {
    const res = await post(MINIMAL);
    expect(res.status).toBe(200);
    expect(mocks.rpcCalls).toHaveLength(2);
    const pd = (mocks.rpcCalls.find((c) => c.name === "submit_creator_application_v2")?.args.p_data ?? {}) as Record<string, unknown>;
    expect(pd.p_user_id).toBe("u1");
    expect(pd.p_display_name).toBe("Priya Creates");
    expect(pd.p_tagline).toBe("Beauty reviews");
    // Absent optional fields are NOT sent (preserve/default contract).
    expect("p_audience_size" in pd).toBe(false);
    expect("p_content_formats" in pd).toBe(false);
    expect("p_motivation" in pd).toBe(false);
  });
});

describe("POST /api/creator/application — new fields map to the RPC (presence-aware)", () => {
  beforeEach(() => {
    mocks.user = { id: "u1", email: "creator@example.com" };
    mocks.rpcCalls = [];
    mocks.rpcResult = { data: [{ applicationId: "a1" }], error: null };
    mocks.userRow = { birthDate: null };
  });

  function rpcArgs() {
    const submit = mocks.rpcCalls.find((c) => c.name === "submit_creator_application_v2");
    return (submit?.args.p_data ?? {}) as Record<string, unknown>;
  }

  it("passes every screening field through", async () => {
    const body = {
      displayName: "Priya Creates",
      tagline: "Beauty reviews",
      bio: "5 years of beauty content",
      categoryId: "cat_1",
      instagramHandle: "@priya",
      youtubeHandle: "priya",
      websiteUrl: "https://priya.example",
      contentSampleUrl: "https://youtu.be/abc",
      contentSampleType: "video",
      portfolioUrls: ["https://example.com/work"],
      audienceSize: "10k-50k",
      contentLanguages: ["english", "hindi"],
      contentFormats: ["short_video", "other"],
      publishFrequency: "weekly",
      productExperience: "Affiliate content for 2 years",
      motivation: "Reach Indian shoppers",
      equipment: "iPhone 14",
    };
    const res = await post(body);
    expect(res.status).toBe(200);
    expect(mocks.rpcCalls).toHaveLength(2);
    expect(mocks.rpcCalls[1].name).toBe("submit_creator_application_v2");
    const pd = rpcArgs();
    expect(pd.p_user_id).toBe("u1");
    expect(pd.p_audience_size).toBe("10k-50k");
    expect(pd.p_content_languages).toEqual(["english", "hindi"]);
    expect(pd.p_content_formats).toEqual(["short_video", "other"]);
    expect(pd.p_publish_frequency).toBe("weekly");
    expect(pd.p_product_experience).toBe("Affiliate content for 2 years");
    expect(pd.p_motivation).toBe("Reach Indian shoppers");
    expect(pd.p_equipment).toBe("iPhone 14");
    expect(pd.p_portfolio_urls).toEqual(["https://example.com/work"]);
  });

  it("handles a partial submission: omitted keys are not sent", async () => {
    const res = await post({
      displayName: "Partial Creator",
      audienceSize: "0-10k",
      contentFormats: ["other"],
    });
    expect(res.status).toBe(200);
    const pd = rpcArgs();
    expect(pd.p_audience_size).toBe("0-10k");
    expect(pd.p_content_formats).toEqual(["other"]);
    expect("p_content_languages" in pd).toBe(false);
    expect("p_publish_frequency" in pd).toBe(false);
    expect("p_motivation" in pd).toBe(false);
    expect("p_equipment" in pd).toBe(false);
  });

  it("sends blank strings as explicit clears (null)", async () => {
    const res = await post({ displayName: "AB", tagline: "", motivation: "  " });
    expect(res.status).toBe(200);
    const pd = rpcArgs();
    expect(pd.p_tagline).toBeNull();
    expect(pd.p_motivation).toBeNull();
  });

  it("sends explicit null arrays as clears", async () => {
    const res = await post({ displayName: "AB", contentLanguages: null, portfolioUrls: null });
    expect(res.status).toBe(200);
    const pd = rpcArgs();
    expect(pd.p_content_languages).toBeNull();
    expect(pd.p_portfolio_urls).toBeNull();
  });

  it("sends empty arrays as provided ([]), not omitted", async () => {
    const res = await post({ displayName: "AB", contentLanguages: [] });
    expect(res.status).toBe(200);
    const pd = rpcArgs();
    expect(pd.p_content_languages).toEqual([]);
  });
});

describe("POST /api/creator/application — legal requirement gate", () => {
  beforeEach(() => {
    mocks.user = { id: "u1", email: "creator@example.com" };
    mocks.rpcCalls = [];
    mocks.rpcResult = { data: [{ applicationId: "a1" }], error: null };
  });

  it("409s with LEGAL_REQUIREMENT_PENDING when an enabled, unmet requirement exists", async () => {
    mocks.rpcResult = {
      data: [
        { documentId: "d1", slug: "creator-terms", title: "Creator Terms", category: "CONTRACT", latestVersionId: "v1", latestVersion: "1.0", status: "NOT_ACCEPTED" },
      ],
      error: null,
    };
    const res = await post(MINIMAL);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("LEGAL_REQUIREMENT_PENDING");
    expect(mocks.rpcCalls).toHaveLength(1);
    expect(mocks.rpcCalls[0].name).toBe("get_service_legal_requirements");
  });

  it("proceeds when no requirement is pending", async () => {
    mocks.rpcResult = { data: [], error: null };
    const res = await post(MINIMAL);
    expect(res.status).toBe(200);
    expect(mocks.rpcCalls).toHaveLength(2);
    expect(mocks.rpcCalls[1].name).toBe("submit_creator_application_v2");
  });

  it("403s with GUARDIAN_CONFIRMATION_REQUIRED for an under-18 account without consent", async () => {
    mocks.userRow = { birthDate: "2011-06-15" };
    const res = await post(MINIMAL);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("GUARDIAN_CONFIRMATION_REQUIRED");
    expect(mocks.rpcCalls).toHaveLength(1);
    expect(mocks.rpcCalls[0].name).toBe("get_service_legal_requirements");
  });

  it("proceeds for an under-18 account once guardian consent is sent", async () => {
    mocks.userRow = { birthDate: "2011-06-15" };
    mocks.rpcResult = { data: [], error: null };
    const res = await post({ ...MINIMAL, guardianConsent: true });
    expect(res.status).toBe(200);
    expect(mocks.rpcCalls).toHaveLength(2);
    expect(mocks.rpcCalls[1].name).toBe("submit_creator_application_v2");
  });
});
