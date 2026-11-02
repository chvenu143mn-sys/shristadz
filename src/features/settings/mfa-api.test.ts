import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONNECTION_ERROR,
  MFA_ENDPOINT,
  mfaRequest,
  type RecoveryCodesResponse,
  type VerifyResponse,
} from "./mfa-api";

const fetchMock = vi.fn();

/** Minimal Response stand-in: only what mfaRequest touches. */
function response(ok: boolean, body: unknown) {
  return {
    ok,
    json: vi.fn(async () => {
      if (body instanceof Error) throw body;
      return body;
    }),
  };
}

function lastCall() {
  const call = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
  return { url: call[0] as string, init: (call[1] ?? {}) as RequestInit };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("mfaRequest request shape", () => {
  it("always targets the one MFA endpoint", async () => {
    fetchMock.mockResolvedValueOnce(response(true, { enabled: false, hasSecret: false }));
    await mfaRequest({ method: "GET" });
    expect(lastCall().url).toBe(MFA_ENDPOINT);
  });

  it("sends no body and no content-type when the caller has none", async () => {
    fetchMock.mockResolvedValueOnce(response(true, {}));
    await mfaRequest({ method: "POST" });
    const { init } = lastCall();
    expect(init.method).toBe("POST");
    expect(init.body).toBeUndefined();
    expect(init.headers).toBeUndefined();
  });

  it("serialises the body as JSON with the JSON content type when given one", async () => {
    fetchMock.mockResolvedValueOnce(response(true, {}));
    await mfaRequest({ method: "PATCH", body: { action: "verify", code: "123456" } });
    const { init } = lastCall();
    expect(init.method).toBe("PATCH");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(init.body).toBe('{"action":"verify","code":"123456"}');
  });

  it("drops an undefined code from the JSON, matching JSON.stringify semantics", async () => {
    fetchMock.mockResolvedValueOnce(response(true, {}));
    await mfaRequest({ method: "PATCH", body: { action: "email-enable-start", code: undefined } });
    expect(lastCall().init.body).toBe('{"action":"email-enable-start"}');
  });
});

describe("mfaRequest success", () => {
  it("hands back the parsed body on a 2xx", async () => {
    fetchMock.mockResolvedValueOnce(response(true, { enabled: true, hasSecret: true }));
    const res = await mfaRequest<{ enabled: boolean }>({ method: "GET" });
    expect(res).toEqual({ ok: true, json: { enabled: true, hasSecret: true } });
  });

  it("treats a 200 whose payload the caller refuses as a failure", async () => {
    fetchMock.mockResolvedValueOnce(response(true, { error: "That code isn't valid" }));
    const sink = vi.fn();
    const res = await mfaRequest<VerifyResponse>({
      method: "PATCH",
      body: { action: "verify", code: "000000" },
      errorSink: sink,
      fallback: "Verification failed",
      accept: (json) => Boolean(json.success),
    });
    expect(res.ok).toBe(false);
    expect(sink).toHaveBeenCalledWith("That code isn't valid");
  });

  it("falls back to the caller wording when a refused 200 carries no message", async () => {
    fetchMock.mockResolvedValueOnce(response(true, {}));
    const sink = vi.fn();
    await mfaRequest<VerifyResponse>({
      method: "PATCH",
      errorSink: sink,
      fallback: "Verification failed",
      accept: (json) => Boolean(json.success),
    });
    expect(sink).toHaveBeenCalledWith("Verification failed");
  });
});

describe("mfaRequest failure", () => {
  it("surfaces the server message on a non-2xx", async () => {
    fetchMock.mockResolvedValueOnce(response(false, { error: "Rate limited" }));
    const sink = vi.fn();
    const res = await mfaRequest({
      method: "PATCH",
      errorSink: sink,
      fallback: "Something went wrong",
    });
    expect(res).toEqual({ ok: false, json: null });
    expect(sink).toHaveBeenCalledWith("Rate limited");
  });

  it("reads an object-shaped error message as well as a string", async () => {
    fetchMock.mockResolvedValueOnce(response(false, { error: { message: "MFA is locked" } }));
    const sink = vi.fn();
    await mfaRequest({ method: "PATCH", errorSink: sink, fallback: "Something went wrong" });
    expect(sink).toHaveBeenCalledWith("MFA is locked");
  });

  it("maps a rate-limit code to the shared wording instead of the fallback", async () => {
    fetchMock.mockResolvedValueOnce(response(false, { error: { code: "RATE_LIMITED" } }));
    const sink = vi.fn();
    await mfaRequest({ method: "PATCH", errorSink: sink, fallback: "Something went wrong" });
    expect(sink).toHaveBeenCalledWith("Too many requests. Wait a moment and try again.");
  });

  it("reports a thrown network error as a connection problem", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const sink = vi.fn();
    const res = await mfaRequest({ method: "GET", errorSink: sink, fallback: "unused" });
    expect(res).toEqual({ ok: false, json: null });
    expect(sink).toHaveBeenCalledWith(CONNECTION_ERROR);
  });

  it("reports an unparseable 200 body as a connection problem, not a success", async () => {
    // A captive-portal / proxy HTML page arrives as 200 with no JSON.
    fetchMock.mockResolvedValueOnce(response(true, new Error("Unexpected token < in JSON")));
    const sink = vi.fn();
    const res = await mfaRequest({ method: "GET", errorSink: sink, fallback: "unused" });
    expect(res.ok).toBe(false);
    expect(sink).toHaveBeenCalledWith(CONNECTION_ERROR);
  });

  it("says nothing at all when the caller supplied no sink", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const res = await mfaRequest({ method: "GET" });
    expect(res).toEqual({ ok: false, json: null });
  });

  it("does not run the caller's accept check when the status already failed", async () => {
    fetchMock.mockResolvedValueOnce(response(false, { codes: ["a"] }));
    const accept = vi.fn(() => true);
    await mfaRequest<RecoveryCodesResponse>({
      method: "PATCH",
      accept,
      fallback: "Could not generate recovery codes",
    });
    expect(accept).not.toHaveBeenCalled();
  });

  it("never rejects, so callers need no try/catch around it", async () => {
    fetchMock.mockRejectedValueOnce(new Error("dns failure"));
    await expect(mfaRequest({ method: "GET" })).resolves.toEqual({ ok: false, json: null });
  });
});