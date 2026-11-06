import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => {
  type Result = { data?: any; error?: any };
  const state = {
    queries: [] as Array<{ table: string; selectArgs: unknown; selectOpts: unknown; orderArgs: unknown }>,
    results: {} as Record<string, Result[]>,
  };
  const dequeue = (table: string): Result => {
    const queue = state.results[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const record = { table, selectArgs: undefined as unknown, selectOpts: undefined as unknown, orderArgs: undefined as unknown };
    state.queries.push(record);
    const q: any = {};
    for (const m of ["select", "insert", "update", "delete", "eq", "order", "limit", "or"]) {
      q[m] = (...args: any[]) => {
        if (m === "select") {
          record.selectArgs = args[0];
          record.selectOpts = args[1];
        }
        if (m === "order") record.orderArgs = args[0];
        return q;
      };
    }
    q.maybeSingle = async () => dequeue(table);
    q.single = async () => dequeue(table);
    q.then = (onF: any, onR: any) => Promise.resolve(dequeue(table)).then(onF, onR);
    return q;
  }
  const admin = {
    from: (table: string) => builder(table),
    rpc: async () => ({ error: null }),
  };
  return { state, admin };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));

import { GET } from "./route";
import { requireAdminWithRateLimit } from "@/lib/session";

function requestWithQuery(qs: string): NextRequest {
  return new Request(`http://localhost/api/applications${qs ? `?${qs}` : ""}`) as NextRequest;
}

const BRAND_ROWS = [
  {
    id: "b1", userId: "u1", status: "PENDING",
    brandName: "Aurora", website: "https://a.in", category: "Beauty", contactEmail: "a@x.test",
    pitch: "…", rejectionReason: null, createdAt: "2026-10-06",
  },
  {
    id: "b2", userId: "u3", status: "APPROVED",
    brandName: "Bolt", website: null, category: null, contactEmail: "b@x.test",
    pitch: null, rejectionReason: null, createdAt: "2026-10-04",
  },
];

const CREATOR_ROWS = [
  {
    id: "c1", userId: "u2", status: "REVIEW",
    displayName: "Ravi", tagline: null, bio: null, categoryId: null,
    instagramHandle: null, youtubeHandle: null, websiteUrl: null,
    contentSampleUrl: null, contentSampleType: null,
    portfolioUrls: ["https://example.com/work"], audienceSize: "10k-50k",
    contentLanguages: ["english"], contentFormats: ["short_video"],
    publishFrequency: "weekly", productExperience: "2y", motivation: "grow", equipment: "iPhone",
    rejectionReason: null, createdAt: "2026-10-05",
  },
  {
    id: "c2", userId: "u4", status: "REJECTED",
    displayName: "Meera", tagline: null, bio: null, categoryId: null,
    rejectionReason: "not a fit", createdAt: "2026-10-03",
  },
];

describe("GET /api/applications  -  dual-kind queue merge (Task 11)", () => {
  beforeEach(() => {
    h.state.queries.length = 0;
    h.state.results = {};
    vi.mocked(requireAdminWithRateLimit).mockResolvedValue({ user: { id: "admin-1" } } as any);
  });

  it("merges both queues with applicant joins and keeps creator REVIEW raw", async () => {
    h.state.results["BrandApplication"] = [{ data: [BRAND_ROWS[0]], error: null }];
    h.state.results["CreatorApplication"] = [{ data: [CREATOR_ROWS[0]], error: null }];
    const res = await GET(requestWithQuery(""));
    const body = await res.json();
    expect(body.applications).toHaveLength(2);
    expect(body.applications.find((a: any) => a.kind === "creator").status).toBe("REVIEW");
    expect(body.applications.find((a: any) => a.kind === "creator").applicant.username).toBe("ravi");
    // sorted createdAt desc: brand first
    expect(body.applications[0].kind).toBe("brand");
    expect(body.applications[0].id).toBe("b1");
    expect(body.applications[0].applicant).toMatchObject({ id: "u1", username: "aurora", email: "a@x.test" });
    expect(body.applications[0].payload).toMatchObject({
      brandName: "Aurora",
      website: "https://a.in",
      category: "Beauty",
      contactEmail: "a@x.test",
    });
    expect(body.applications[1].payload).toMatchObject({
      displayName: "Ravi",
      portfolioUrls: ["https://example.com/work"],
      audienceSize: "10k-50k",
      contentLanguages: ["english"],
      contentFormats: ["short_video"],
      publishFrequency: "weekly",
      productExperience: "2y",
      motivation: "grow",
      equipment: "iPhone",
    });
    expect(body.applications[1].rejectionReason).toBeNull();
  });

  it("uses the joined applicant object verbatim when PostgREST returns one", async () => {
    h.state.results["BrandApplication"] = [{
      data: [{
        ...BRAND_ROWS[0],
        applicant: { id: "u1", username: "joined-name", email: "joined@x.test", role: "USER", isAdmin: false },
      }],
      error: null,
    }];
    h.state.results["CreatorApplication"] = [{ data: [], error: null }];
    const res = await GET(requestWithQuery(""));
    const body = await res.json();
    expect(body.applications[0].applicant).toEqual({
      id: "u1", username: "joined-name", email: "joined@x.test", role: "USER", isAdmin: false,
    });
  });

  it("filters by kind and by status", async () => {
    h.state.results["BrandApplication"] = [
      { data: BRAND_ROWS, error: null },
      { data: BRAND_ROWS, error: null },
      { data: BRAND_ROWS, error: null },
    ];
    h.state.results["CreatorApplication"] = [
      { data: CREATOR_ROWS, error: null },
      { data: CREATOR_ROWS, error: null },
      { data: CREATOR_ROWS, error: null },
    ];

    const byKind = await (await GET(requestWithQuery("kind=creator"))).json();
    expect(byKind.applications).toHaveLength(2);
    expect(byKind.applications.every((a: any) => a.kind === "creator")).toBe(true);

    const byStatus = await (await GET(requestWithQuery("status=REVIEW"))).json();
    expect(byStatus.applications).toHaveLength(1);
    expect(byStatus.applications[0].id).toBe("c1");

    const combined = await (await GET(requestWithQuery("kind=brand&status=APPROVED"))).json();
    expect(combined.applications).toHaveLength(1);
    expect(combined.applications[0].id).toBe("b2");
  });

  it("selects with the applicant User join on both queues, ordered createdAt desc", async () => {
    const res = await GET(requestWithQuery(""));
    expect(res.status).toBe(200);
    const brandQ = h.state.queries.find((q) => q.table === "BrandApplication");
    expect(brandQ).toBeDefined();
    expect(String(brandQ!.selectArgs)).toContain('applicant:User!BrandApplication_userId_fkey(id, username, email, role, "isAdmin")');
    expect(brandQ!.orderArgs).toBe("createdAt");
    const creatorQ = h.state.queries.find((q) => q.table === "CreatorApplication");
    expect(creatorQ).toBeDefined();
    expect(String(creatorQ!.selectArgs)).toContain('applicant:User!CreatorApplication_userId_fkey(id, username, email, role, "isAdmin")');
    expect(creatorQ!.orderArgs).toBe("createdAt");
  });

  it("401s without an admin session", async () => {
    vi.mocked(requireAdminWithRateLimit).mockResolvedValueOnce({
      error: new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }),
    } as any);
    const res = await GET(requestWithQuery(""));
    expect(res.status).toBe(401);
    expect(h.state.queries).toHaveLength(0);
  });

  it("500s when a queue query errors", async () => {
    h.state.results["BrandApplication"] = [{ data: null, error: { message: "db down" } }];
    const res = await GET(requestWithQuery(""));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Failed to fetch applications");
  });
});

const ELITE_ROWS = [
  {
    id: "e1", userId: "u5", state: "REQUESTED", feedback: null, note: "Want to grow",
    priorPlan: "PRO", priorStatus: "ACTIVE", durationDays: null, validUntil: null,
    grantedById: null, grantedAt: null, decidedAt: null, decisionBy: null,
    createdAt: "2026-10-07",
  },
  {
    id: "e2", userId: "u6", state: "REJECTED", feedback: "Eligibility unverified", note: null,
    priorPlan: "FREE", priorStatus: "NONE", durationDays: null, validUntil: null,
    grantedById: null, grantedAt: null, decidedAt: "2026-10-02", decisionBy: "admin-1",
    createdAt: "2026-10-01",
  },
];

describe("GET /api/applications  -  the Elite queue joins the merge", () => {
  beforeEach(() => {
    h.state.queries.length = 0;
    h.state.results = {};
    vi.mocked(requireAdminWithRateLimit).mockResolvedValue({ user: { id: "admin-1" } } as any);
  });

  it("maps a grant row to status=state, and only surfaces feedback as a rejection reason when it WAS rejected", async () => {
    h.state.results["EliteGrant"] = [{ data: ELITE_ROWS, error: null }];
    const body = await (await GET(requestWithQuery(""))).json();

    const requested = body.applications.find((a: any) => a.id === "e1");
    expect(requested.kind).toBe("elite");
    expect(requested.status).toBe("REQUESTED");
    // `feedback` doubles as the admin's approval note  -  showing it under a
    // "Rejection reason" heading on an approved row would be a lie.
    expect(requested.rejectionReason).toBeNull();
    expect(requested.payload).toMatchObject({
      note: "Want to grow",
      priorPlan: "PRO",
      durationDays: null,
      validUntil: null,
    });

    const rejected = body.applications.find((a: any) => a.id === "e2");
    expect(rejected.rejectionReason).toBe("Eligibility unverified");
    expect(rejected.status).toBe("REJECTED");
  });

  it("falls back to the row's own userId for a name, since EliteGrant carries no display field", async () => {
    h.state.results["EliteGrant"] = [{ data: [ELITE_ROWS[0]], error: null }];
    const body = await (await GET(requestWithQuery(""))).json();
    expect(body.applications[0].applicant).toMatchObject({ id: "u5", username: "u5", email: null });
  });

  it("filters by kind=elite and by status=REQUESTED", async () => {
    h.state.results["EliteGrant"] = [
      { data: ELITE_ROWS, error: null },
      { data: ELITE_ROWS, error: null },
      { data: ELITE_ROWS, error: null },
    ];

    const byKind = await (await GET(requestWithQuery("kind=elite"))).json();
    expect(byKind.applications).toHaveLength(2);
    expect(byKind.applications.every((a: any) => a.kind === "elite")).toBe(true);

    const byStatus = await (await GET(requestWithQuery("status=REQUESTED"))).json();
    expect(byStatus.applications).toHaveLength(1);
    expect(byStatus.applications[0].id).toBe("e1");
  });

  it("queries EliteGrant with its own applicant join", async () => {
    await GET(requestWithQuery(""));
    const q = h.state.queries.find((x) => x.table === "EliteGrant");
    expect(q).toBeDefined();
    expect(String(q!.selectArgs)).toContain(
      'applicant:User!EliteGrant_userId_fkey(id, username, email, role, "isAdmin")'
    );
    expect(q!.orderArgs).toBe("createdAt");
  });

  it("500s when the Elite queue errors", async () => {
    h.state.results["EliteGrant"] = [{ data: null, error: { message: "db down" } }];
    const res = await GET(requestWithQuery(""));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Failed to fetch applications");
  });
});
