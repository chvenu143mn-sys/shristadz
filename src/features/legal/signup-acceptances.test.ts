import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordSignupAcceptances, SIGNUP_ACCEPTANCE_SLUGS } from "./signup-acceptances";

const statusBody = {
  status: {
    documents: [
      {
        documentId: "d-terms",
        slug: "terms-of-service",
        title: "Terms of Service",
        isRequired: true,
        requiresAcceptance: true,
        latestVersionId: "v-terms",
        latestVersion: "1.0",
        category: "CONTRACT",
        status: "NOT_ACCEPTED",
      },
      {
        documentId: "d-privacy",
        slug: "privacy-policy",
        title: "Privacy Policy",
        isRequired: true,
        requiresAcceptance: true,
        latestVersionId: "v-privacy",
        latestVersion: "2.1",
        category: "NOTICE",
        status: "NOT_ACCEPTED",
      },
      {
        documentId: "d-guides",
        slug: "community-guidelines",
        title: "Community Guidelines",
        isRequired: true,
        requiresAcceptance: true,
        latestVersionId: "v-guides",
        latestVersion: "1.0",
        category: "CONTRACT",
        status: "NOT_ACCEPTED",
      },
    ],
    pendingRequirements: [],
    pendingNotifications: [],
    hasBlockingReacceptance: false,
  },
};

describe("recordSignupAcceptances", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/legal/status")) {
        return { ok: true, status: 200, json: async () => statusBody } as Response;
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) } as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("exposes exactly the documents the signup checkbox names", () => {
    expect(SIGNUP_ACCEPTANCE_SLUGS).toEqual([
      "terms-of-service",
      "community-guidelines",
      "content-copyright-policy",
      "privacy-policy",
    ]);
  });

  it("accepts the required contracts and acknowledges the Privacy notice, with SIGNUP/CHECKBOX metadata", async () => {
    await recordSignupAcceptances();
    const acceptCalls = fetchMock.mock.calls.filter((c) => String(c[0]).includes("/api/legal/accept"));
    const noticeCalls = fetchMock.mock.calls.filter((c) => String(c[0]).includes("/api/legal/notice"));
    expect(acceptCalls).toHaveLength(2);
    expect(noticeCalls).toHaveLength(1);
    const acceptBodies = acceptCalls.map(
      (c) => JSON.parse(String((c[1] as RequestInit).body)) as Record<string, string>
    );
    expect(acceptBodies.map((b) => b.documentId).sort()).toEqual(["d-guides", "d-terms"]);
    const noticeBody = JSON.parse(String((noticeCalls[0]![1] as RequestInit).body)) as Record<string, string>;
    expect(noticeBody.documentId).toBe("d-privacy");
    for (const body of [...acceptBodies, noticeBody]) {
      expect(body.source).toBe("SIGNUP");
      expect(body.acceptanceMethod).toBe("CHECKBOX");
      expect(typeof body.versionId).toBe("string");
    }
  });

  it("does nothing when the status call fails or is unauthorized", async () => {
    const failing = vi.fn(async (input: RequestInfo | URL) => ({
      ok: false,
      status: 401,
      json: async () => ({}),
    })) as ReturnType<typeof vi.fn>;
    vi.stubGlobal("fetch", failing);
    await expect(recordSignupAcceptances()).resolves.toBeUndefined();
    const calls = failing.mock.calls;
    expect(calls.filter((c) => String(c[0]).includes("/api/legal/accept"))).toHaveLength(0);
    expect(calls.filter((c) => String(c[0]).includes("/api/legal/notice"))).toHaveLength(0);
  });

  it("swallows network errors without rejecting", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    await expect(recordSignupAcceptances()).resolves.toBeUndefined();
  });

  it("continues past an acceptance that returns a non-ok response", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes("/api/legal/status")) {
          return { ok: true, status: 200, json: async () => statusBody } as Response;
        }
        seen.push(String(input));
        return { ok: false, status: 500, json: async () => ({ error: "boom" }) } as Response;
      })
    );
    await expect(recordSignupAcceptances()).resolves.toBeUndefined();
    expect(seen).toHaveLength(3);
  });
});
