import { describe, expect, it, vi } from "vitest";
import {
  acceptLegalVersion,
  acknowledgeNotice,
  denyConsent,
  getMyLegalHistory,
  getServiceLegalRequirements,
  grantConsent,
  markNoticePresented,
  newRequestId,
  rejectLegalPolicy,
  withdrawConsent,
} from "./legal";

type RpcCall = { name: string; args: Record<string, unknown> };

function mockSupabase(returns: unknown[] = []) {
  const calls: RpcCall[] = [];
  let index = 0;
  const client = {
    rpc: vi.fn(async (name: string, args: Record<string, unknown>) => {
      calls.push({ name, args });
      const value = returns[Math.min(index, returns.length - 1)];
      index += 1;
      return { data: value ?? null, error: null };
    }),
  } as never;
  return { calls, client };
}

describe("legal RPC wrappers - hardening contracts", () => {
  it("forwards requestId on accept, reject, and acknowledge", async () => {
    const { calls, client } = mockSupabase([{ ok: true }, { ok: true }, { ok: true }]);
    await acceptLegalVersion(client, { documentId: "d", versionId: "v", source: "POPUP", acceptanceMethod: "BUTTON", requestId: "r1" });
    await rejectLegalPolicy(client, { documentId: "d", versionId: "v", source: "POPUP", acceptanceMethod: "BUTTON", requestId: "r1" });
    await acknowledgeNotice(client, { documentId: "d", versionId: "v", source: "POPUP", acceptanceMethod: "BUTTON", requestId: "r1" });
    for (const call of calls) expect(call.args.p_request_id).toBe("r1");
    expect(calls.map((c) => c.name).sort()).toEqual(["accept_legal_version", "acknowledge_notice", "reject_legal_policy"]);
  });

  it("never accepts a client-supplied user id on any legal RPC", async () => {
    const { calls, client } = mockSupabase([{ ok: true }, { ok: true }, { ok: true }, { ok: true }, { ok: true }]);
    await acceptLegalVersion(client, { documentId: "d", versionId: "v", source: "OTHER", acceptanceMethod: "API" });
    await grantConsent(client, "ANALYTICS");
    await withdrawConsent(client, "ANALYTICS");
    await denyConsent(client, "ANALYTICS");
    await markNoticePresented(client, "v");
    for (const call of calls) {
      expect(Object.keys(call.args)).not.toContain("p_user_id");
      expect(Object.keys(call.args)).not.toContain("userId");
    }
  });

  it("consent wrappers pass a null policy version and requestId", async () => {
    const { calls, client } = mockSupabase([{ ok: true }, { ok: true }, { ok: true }]);
    await grantConsent(client, "ANALYTICS", "rA");
    await withdrawConsent(client, "ANALYTICS", "rB");
    await denyConsent(client, "OPTIONAL_TRACKING", "rC");
    expect(calls[0]!.args).toEqual({ p_purpose: "ANALYTICS", p_policy_version_id: null, p_request_id: "rA" });
    expect(calls[1]!.args.p_request_id).toBe("rB");
    expect(calls[2]!.args).toMatchObject({ p_purpose: "OPTIONAL_TRACKING", p_request_id: "rC" });
  });

  it("newRequestId returns unique identifiers", () => {
    const a = newRequestId();
    const b = newRequestId();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("getMyLegalHistory tolerates null and non-array payloads", async () => {
    const { client } = mockSupabase([null]);
    expect(await getMyLegalHistory(client)).toEqual({ history: [] });
  });

  it("getMyLegalHistory returns the raw history array", async () => {
    const row = { id: 1, type: "consent", purpose: "ANALYTICS", status: "DENIED", createdAt: "2026-11-09T00:00:00Z" };
    const { client } = mockSupabase([{ history: [row] }]);
    const result = await getMyLegalHistory(client, { limit: 10, offset: 0 });
    expect(result.history).toEqual([row]);
  });

  it("getServiceLegalRequirements tolerates non-array payloads and maps arrays", async () => {
    const empty = mockSupabase([{ unexpected: true }]);
    expect(await getServiceLegalRequirements(empty.client, "SUBSCRIPTION")).toEqual([]);
    const one = mockSupabase([[{ documentId: "d", status: "NOT_ACCEPTED" }]]);
    const rows = await getServiceLegalRequirements(one.client, "BRAND_ONBOARDING");
    expect(rows).toHaveLength(1);
    expect(one.calls[0]!.args).toEqual({ p_service: "BRAND_ONBOARDING" });
  });
});
