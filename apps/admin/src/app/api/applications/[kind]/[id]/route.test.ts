import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => {
  type Result = { data?: any; error?: any };
  const state = {
    queries: [] as Array<{ table: string; eqs: string[]; inserted?: unknown }>,
    results: {} as Record<string, Result[]>,
  };
  const dequeue = (table: string): Result => {
    const queue = state.results[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const record = { table, eqs: [] as string[], inserted: undefined as unknown };
    state.queries.push(record);
    const q: any = {};
    for (const m of ["select", "insert", "update", "delete", "eq", "order", "limit", "or"]) {
      q[m] = (...args: any[]) => {
        if (m === "eq") record.eqs.push(String(args[0]));
        if (m === "insert") record.inserted = args[0];
        return q;
      };
    }
    q.maybeSingle = async () => dequeue(table);
    q.single = async () => dequeue(table);
    q.then = (onF: any, onR: any) => Promise.resolve(dequeue(table)).then(onF, onR);
    return q;
  }
  const rpc = vi.fn(async () => ({ data: { applicationId: "b1", userId: "u1", status: "APPROVED", applicantEmail: "a@x.test" }, error: null }));
  const admin = {
    from: (table: string) => builder(table),
    rpc,
  };
  return { state, admin, rpc };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/audit", () => ({ logAdminAction: vi.fn(async () => undefined) }));
vi.mock("@/lib/notify", () => ({ notifyUser: vi.fn(async () => undefined) }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(async () => ({ ok: true })) }));

import { POST } from "./route";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";
import { notifyUser } from "@/lib/notify";
import { sendEmail } from "@/lib/email";

function reviewReq(body: unknown): NextRequest {
  return new Request("http://localhost/api/applications/brand/b1", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }) as NextRequest;
}

const ctx = (kind: string, id: string) => ({ params: Promise.resolve({ kind, id }) });

describe("POST /api/applications/[kind]/[id]  -  session-derived review dispatch (Task 11)", () => {
  beforeEach(() => {
    h.state.queries.length = 0;
    h.state.results = {};
    h.rpc.mockReset();
    h.rpc.mockResolvedValue({
      data: { applicationId: "b1", userId: "u1", status: "APPROVED", applicantEmail: "a@x.test" },
      error: null,
    });
    vi.mocked(requireAdminWithRateLimit).mockResolvedValue({ user: { id: "admin-1" } } as any);
    vi.mocked(logAdminAction).mockClear();
    vi.mocked(notifyUser).mockClear();
    vi.mocked(sendEmail).mockClear();
  });

  it("passes the SESSION admin id as p_admin_user_id and ignores any id in the body", async () => {
    const res = await POST(reviewReq({ decision: "APPROVE", adminUserId: "attacker" }), ctx("brand", "b1"));
    expect(res.status).toBe(200);
    expect(h.rpc).toHaveBeenCalledWith("review_brand_application",
      expect.objectContaining({ p_admin_user_id: "admin-1", p_id: "b1", p_decision: "APPROVE" }));
    expect(JSON.stringify(h.rpc.mock.calls[0][1])).not.toContain("attacker");
  });

  it("400s REJECT without feedback before calling the RPC", async () => {
    const res = await POST(reviewReq({ decision: "REJECT", feedback: "   " }), ctx("brand", "b1"));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Feedback is required");
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("400s an invalid or null decision before calling the RPC (nullable p_decision never reaches SQL)", async () => {
    for (const decision of [null, undefined, "APPROVED", 42, {}]) {
      const res = await POST(reviewReq({ decision }), ctx("brand", "b1"));
      expect(res.status).toBe(400);
    }
    const missing = await POST(reviewReq({}), ctx("brand", "b1"));
    expect(missing.status).toBe(400);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("maps 'already' errors to 409 and 'Feedback is required' to 400", async () => {
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "Application is already APPROVED" } });
    const already = await POST(reviewReq({ decision: "APPROVE" }), ctx("brand", "b1"));
    expect(already.status).toBe(409);
    expect((await already.json()).error).toBe("Application is already APPROVED");

    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "application not found" } });
    const missing = await POST(reviewReq({ decision: "APPROVE" }), ctx("brand", "b1"));
    expect(missing.status).toBe(409);

    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "Applicant no longer eligible" } });
    const ineligible = await POST(reviewReq({ decision: "APPROVE" }), ctx("brand", "b1"));
    expect(ineligible.status).toBe(409);

    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "Feedback is required to reject an application" } });
    const feedbackErr = await POST(reviewReq({ decision: "REJECT", feedback: "x" }), ctx("brand", "b1"));
    expect(feedbackErr.status).toBe(400);
    expect((await feedbackErr.json()).error).toBe("Feedback is required to reject an application");

    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "connection reset by peer" } });
    const other = await POST(reviewReq({ decision: "APPROVE" }), ctx("brand", "b1"));
    expect(other.status).toBe(500);
    expect((await other.json()).error).toBe("Failed to review application");
  });

  it("creator kind dispatches approve_creator_application / reject_creator_application", async () => {
    const approve = await POST(reviewReq({ decision: "APPROVE" }), ctx("creator", "c1"));
    expect(approve.status).toBe(200);
    expect(h.rpc).toHaveBeenCalledWith("approve_creator_application",
      expect.objectContaining({ p_application_id: "c1", p_admin_user_id: "admin-1" }));

    const reject = await POST(reviewReq({ decision: "REJECT", feedback: "Needs a portfolio link" }), ctx("creator", "c1"));
    expect(reject.status).toBe(200);
    expect(h.rpc).toHaveBeenLastCalledWith("reject_creator_application",
      expect.objectContaining({ p_application_id: "c1", p_admin_user_id: "admin-1", p_reason: "Needs a portfolio link" }));
  });

  it("sends the applicant decision email best-effort and writes logAdminAction", async () => {
    const res = await POST(reviewReq({ decision: "APPROVE" }), ctx("brand", "b1"));
    expect(res.status).toBe(200);
    expect(vi.mocked(sendEmail)).toHaveBeenCalledWith(expect.objectContaining({
      to: "a@x.test",
      subject: "Your Getnayi brand application was approved",
      html: expect.stringContaining("brand account is ready"),
    }));
    expect(vi.mocked(logAdminAction)).toHaveBeenCalledWith(expect.objectContaining({
      action: "application.brand.review",
      resourceType: "BrandApplication",
      resourceId: "b1",
      after: { decision: "APPROVE", feedback: null },
    }));

    vi.mocked(sendEmail).mockClear();
    vi.mocked(logAdminAction).mockClear();
    h.state.results["User"] = [{ data: { email: "r@x.test" }, error: null }];
    h.rpc.mockResolvedValue({
      data: { applicationId: "c1", userId: "u2", status: "REJECTED", reason: "no portfolio" },
      error: null,
    });
    const creator = await POST(reviewReq({ decision: "REJECT", feedback: "no portfolio" }), ctx("creator", "c1"));
    expect(creator.status).toBe(200);
    expect(vi.mocked(sendEmail)).toHaveBeenCalledWith(expect.objectContaining({
      to: "r@x.test",
      subject: "Your Getnayi creator application needs changes",
    }));
    expect(vi.mocked(logAdminAction)).toHaveBeenCalledWith(expect.objectContaining({
      action: "application.creator.review",
      resourceType: "CreatorApplication",
      resourceId: "c1",
      after: { decision: "REJECT", feedback: "no portfolio" },
    }));
  });

  it("writes the in-app row via notifyUser for creator kind only (brand RPC writes its own)", async () => {
    h.state.results["User"] = [{ data: { email: "r@x.test" }, error: null }];
    h.rpc.mockResolvedValue({
      data: { applicationId: "c1", userId: "u2", status: "REJECTED", reason: "no portfolio" },
      error: null,
    });
    await POST(reviewReq({ decision: "REJECT", feedback: "no portfolio" }), ctx("creator", "c1"));
    expect(vi.mocked(notifyUser)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(notifyUser)).toHaveBeenCalledWith(expect.objectContaining({
      userId: "u2",
      type: "ACCOUNT_UPDATE",
      data: expect.objectContaining({ kind: "creator_application", applicationId: "c1", decision: "REJECT" }),
    }));

    vi.mocked(notifyUser).mockClear();
    h.rpc.mockResolvedValue({
      data: { applicationId: "b1", userId: "u1", status: "APPROVED", applicantEmail: "a@x.test" },
      error: null,
    });
    await POST(reviewReq({ decision: "APPROVE" }), ctx("brand", "b1"));
    expect(vi.mocked(notifyUser)).not.toHaveBeenCalled();
  });

  it("404s an unknown kind before any RPC", async () => {
    const res = await POST(reviewReq({ decision: "APPROVE" }), ctx("shop", "b1"));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("Not found");
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("403s when the admin gate denies (non-admin session)", async () => {
    vi.mocked(requireAdminWithRateLimit).mockResolvedValueOnce({
      error: new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }),
    } as any);
    const res = await POST(reviewReq({ decision: "APPROVE" }), ctx("brand", "b1"));
    expect(res.status).toBe(403);
    expect(h.rpc).not.toHaveBeenCalled();
  });
});

describe("POST /api/applications/elite/[id]  -  Elite grants are decided with a chosen duration", () => {
  const eliteReq = (body: unknown): NextRequest =>
    new Request("http://localhost/api/applications/elite/e1", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    }) as NextRequest;

  const ACTIVE_RESULT = {
    data: {
      ok: true,
      status: "ACTIVE",
      userId: "u9",
      validUntil: "2027-01-01T00:00:00.000Z",
      durationDays: 30,
    },
    error: null,
  };

  beforeEach(() => {
    h.state.queries.length = 0;
    h.state.results = {};
    h.rpc.mockReset();
    h.rpc.mockResolvedValue(ACTIVE_RESULT);
    vi.mocked(requireAdminWithRateLimit).mockResolvedValue({ user: { id: "admin-1" } } as any);
    vi.mocked(logAdminAction).mockClear();
    vi.mocked(notifyUser).mockClear();
    vi.mocked(sendEmail).mockClear();
  });

  it("approve calls decide_elite_request with the SESSION admin id and the duration, ignoring any id in the body", async () => {
    const res = await POST(
      eliteReq({ decision: "APPROVE", durationDays: 90, adminUserId: "attacker" }),
      ctx("elite", "e1")
    );
    expect(res.status).toBe(200);
    expect(h.rpc).toHaveBeenCalledWith(
      "decide_elite_request",
      expect.objectContaining({
        p_id: "e1",
        p_decision: "APPROVE",
        p_admin: "admin-1",
        p_duration_days: 90,
      })
    );
    expect(JSON.stringify(h.rpc.mock.calls[0][1])).not.toContain("attacker");
  });

  it("accepts a numeric string duration, because a number input's DOM value is a string", async () => {
    const res = await POST(eliteReq({ decision: "APPROVE", durationDays: "45" }), ctx("elite", "e1"));
    expect(res.status).toBe(200);
    expect(h.rpc.mock.calls[0][1].p_duration_days).toBe(45);
  });

  it("400s an approve without a duration BEFORE calling the RPC", async () => {
    const res = await POST(eliteReq({ decision: "APPROVE" }), ctx("elite", "e1"));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Duration must be between 1 and 3660 days");
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("400s out-of-range and non-numeric durations before calling the RPC", async () => {
    for (const durationDays of [0, -1, 5000, NaN, "abc", ""]) {
      const res = await POST(eliteReq({ decision: "APPROVE", durationDays }), ctx("elite", "e1"));
      expect(res.status).toBe(400);
    }
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("reject needs feedback and sends no duration", async () => {
    const missing = await POST(eliteReq({ decision: "REJECT", feedback: "  " }), ctx("elite", "e1"));
    expect(missing.status).toBe(400);
    expect(h.rpc).not.toHaveBeenCalled();

    const res = await POST(eliteReq({ decision: "REJECT", feedback: "Eligibility unverified" }), ctx("elite", "e1"));
    expect(res.status).toBe(200);
    expect(h.rpc).toHaveBeenCalledWith(
      "decide_elite_request",
      expect.objectContaining({
        p_id: "e1",
        p_decision: "REJECT",
        p_feedback: "Eligibility unverified",
        p_admin: "admin-1",
      })
    );
    expect(h.rpc.mock.calls[0][1].p_duration_days).toBeUndefined();
  });

  it("maps the RPC's own duration guard to 400", async () => {
    h.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "duration must be between 1 and 3660 days" },
    });
    const res = await POST(eliteReq({ decision: "APPROVE", durationDays: 30 }), ctx("elite", "e1"));
    expect(res.status).toBe(400);
  });

  it("tells a OFFERED (paying) applicant they keep their plan; tells a FREE one it is already active", async () => {
    h.state.results["User"] = [{ data: { email: "e@x.test" }, error: null }];

    h.rpc.mockResolvedValueOnce({
      data: { ...ACTIVE_RESULT.data, status: "OFFERED" },
      error: null,
    });
    await POST(eliteReq({ decision: "APPROVE", durationDays: 30 }), ctx("elite", "e1"));
    expect(vi.mocked(sendEmail)).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "e@x.test",
        subject: "Your Getnayi Elite request was approved",
        html: expect.stringContaining("You keep your current plan"),
      })
    );

    vi.mocked(sendEmail).mockClear();
    // The mock queue is drained by the call above  -  re-arm it before the next.
    h.state.results["User"] = [{ data: { email: "e@x.test" }, error: null }];
    await POST(eliteReq({ decision: "APPROVE", durationDays: 30 }), ctx("elite", "e1"));
    const active = vi.mocked(sendEmail).mock.calls[0][0] as { html: string };
    expect(active.html).toContain("Your Elite access is active for 30 days");
    // Never the false claim that a paying creator's plan was already replaced.
    expect(active.html).not.toContain("You keep your current plan");
  });

  it("writes an EliteGrant audit row carrying the duration and outcome", async () => {
    await POST(eliteReq({ decision: "APPROVE", durationDays: 30 }), ctx("elite", "e1"));
    expect(vi.mocked(logAdminAction)).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "application.elite.review",
        resourceType: "EliteGrant",
        resourceId: "e1",
        after: { decision: "APPROVE", feedback: null, durationDays: 30, status: "ACTIVE" },
      })
    );
  });

  it("writes the in-app row with an elite_grant kind", async () => {
    h.state.results["User"] = [{ data: { email: "e@x.test" }, error: null }];
    await POST(eliteReq({ decision: "APPROVE", durationDays: 30 }), ctx("elite", "e1"));
    expect(vi.mocked(notifyUser)).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "u9",
        type: "ACCOUNT_UPDATE",
        data: expect.objectContaining({ kind: "elite_grant", applicationId: "e1", decision: "APPROVE" }),
      })
    );
  });

  it("still 404s an unknown kind", async () => {
    const res = await POST(eliteReq({ decision: "APPROVE", durationDays: 30 }), ctx("shop", "e1"));
    expect(res.status).toBe(404);
    expect(h.rpc).not.toHaveBeenCalled();
  });
});
