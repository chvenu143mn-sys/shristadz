import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  rpc: vi.fn(async (..._args: any[]): Promise<any> => ({ data: { applicationId: "a1", status: "PENDING" }, error: null })),
  rateOk: true,
  sendEmail: vi.fn(async () => ({ ok: true })),
  userRow: { birthDate: null } as { birthDate: string | null } | null,
  afterTasks: [] as Array<() => unknown>,
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: (task: () => unknown) => {
      h.afterTasks.push(task);
    },
  };
});
vi.mock("@/lib/session", () => ({ getCurrentUser: vi.fn(async () => ({ id: "u1", email: "me@x.test" })) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    rpc: h.rpc,
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: h.userRow, error: null }) }),
      }),
    }),
  })),
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn(async () => ({ ok: h.rateOk, retryAfterMs: 3_600_000 })),
  rateLimitedResponse: (ms: number) => new Response("rate", { status: 429 }),
  ipKey: () => "ip",
  SIGNUP: { limit: 3, windowMs: 3_600_000 },
}));
vi.mock("@/lib/email", () => ({ sendEmail: h.sendEmail }));

import { POST } from "./route";
import { getCurrentUser } from "@/lib/session";

const payload = {
  brandName: "Aurora Labs", website: "https://auroralabs.in", category: "Beauty",
  contactEmail: "founder@auroralabs.in",
  pitch: "Clean skincare made in India, tested by real customers.",
};
const req = (body: unknown) => new Request("http://localhost/api/brand/application", {
  method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" },
}) as any;

async function flushAfter() {
  const tasks = h.afterTasks.splice(0);
  for (const task of tasks) await task();
}

describe("POST /api/brand/application", () => {
  beforeEach(() => {
    h.rpc.mockClear();
    h.sendEmail.mockClear();
    h.afterTasks.length = 0;
    h.rateOk = true;
    h.userRow = { birthDate: null };
  });

  it("401s without a session", async () => {
    vi.mocked(getCurrentUser).mockResolvedValueOnce(null as any);
    expect((await POST(req(payload))).status).toBe(401);
  });

  it("validates before touching the RPC", async () => {
    const res = await POST(req({ brandName: "ab" }));
    expect(res.status).toBe(400);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("passes ONLY the session user id to the RPC (no client-supplied user id)", async () => {
    const res = await POST(req({ ...payload, userId: "someone-else" }));
    expect(res.status).toBe(201);
    expect(h.rpc).toHaveBeenCalledWith("submit_brand_application",
      expect.objectContaining({ p_user_id: "u1" }));
    expect(JSON.stringify(h.rpc.mock.calls[0][1])).not.toContain("someone-else");
    await flushAfter();
    expect(h.sendEmail).toHaveBeenCalled();              // confirmation email, best-effort
  });

  it("returns 201 before the confirmation email is sent", async () => {
    const res = await POST(req(payload));
    expect(res.status).toBe(201);
    expect(h.sendEmail).not.toHaveBeenCalled();
    await flushAfter();
    expect(h.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("keeps the 201 when the confirmation email throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    h.sendEmail.mockRejectedValueOnce(new Error("smtp down"));
    const res = await POST(req(payload));
    expect(res.status).toBe(201);
    await flushAfter();
    expect(h.sendEmail).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });

  it("maps friendly RPC errors to 409 with the message", async () => {
    h.rpc.mockReset();
    let n = 0;
    h.rpc.mockImplementation(async () => {
      n += 1;
      if (n === 2) {
        return { data: null, error: { message: "A review is already in progress for your application." } };
      }
      return { data: [], error: null }; // service requirements gate passes
    });
    const res = await POST(req(payload));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/already in progress/);
  });

  it("409s with LEGAL_REQUIREMENT_PENDING when an enabled, unmet requirement exists", async () => {
    const pending = [{
      documentId: "d1", slug: "brand-seller-agreement", title: "Brand & Seller Agreement",
      category: "CONTRACT", latestVersionId: "v1", latestVersion: "1.0", status: "NOT_ACCEPTED",
    }];
    h.rpc.mockImplementation(async (name: string) =>
      name === "get_service_legal_requirements"
        ? { data: pending, error: null }
        : { data: { applicationId: "a1", status: "PENDING" }, error: null });
    const res = await POST(req(payload));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("LEGAL_REQUIREMENT_PENDING");
    expect(body.error.documents).toHaveLength(1);
    expect(h.sendEmail).not.toHaveBeenCalled();
  });

  it("proceeds when no requirement is pending (config missing or already accepted)", async () => {
    h.rpc.mockImplementation(async (name: string) =>
      name === "get_service_legal_requirements"
        ? { data: [], error: null }
        : { data: { applicationId: "a1", status: "PENDING" }, error: null });
    const res = await POST(req(payload));
    expect(res.status).toBe(201);
  });

  it("403s with GUARDIAN_CONFIRMATION_REQUIRED for an under-18 account without consent", async () => {
    h.userRow = { birthDate: "2011-06-15" }; // 15 years old
    const res = await POST(req(payload));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("GUARDIAN_CONFIRMATION_REQUIRED");
    expect(h.sendEmail).not.toHaveBeenCalled();
  });

  it("proceeds for an under-18 account once guardian consent is sent", async () => {
    h.userRow = { birthDate: "2011-06-15" };
    h.rpc.mockImplementation(async (name: string) =>
      name === "get_service_legal_requirements"
        ? { data: [], error: null }
        : { data: { applicationId: "a1", status: "PENDING" }, error: null });
    const res = await POST(req({ ...payload, guardianConsent: true }));
    expect(res.status).toBe(201);
  });

  it("proceeds for adult accounts without any consent field", async () => {
    h.userRow = { birthDate: "1995-04-10" };
    const res = await POST(req(payload));
    expect(res.status).toBe(201);
  });

  it("429s when rate-limited", async () => {
    h.rateOk = false;
    expect((await POST(req(payload))).status).toBe(429);
  });
});
