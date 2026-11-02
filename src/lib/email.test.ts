import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail } from "./email";

const fetchMock = vi.fn();
const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

function lastRequest() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { url, init, body: JSON.parse(String(init.body)) as Record<string, unknown> };
}

function authHeader(init: RequestInit): string {
  return (init.headers as Record<string, string>)["Authorization"];
}

beforeEach(() => {
  fetchMock.mockReset();
  consoleErrorSpy.mockClear();
  vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);
  vi.stubEnv("ZEPTOMAIL_API_KEY", "live-token-abc123");
  vi.stubEnv("EMAIL_FROM", "Getnayi <alerts@getnayi.com>");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("sendEmail  -  ZeptoMail transport contract", () => {
  it("skips silently when ZEPTOMAIL_API_KEY is missing", async () => {
    vi.stubEnv("ZEPTOMAIL_API_KEY", "");
    const result = await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(result).toEqual({ ok: false, skipped: true, error: "no_api_key" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts to the India data-center endpoint with the key in the auth header", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ request_id: "req_1" }) });
    const result = await sendEmail({ to: "user@example.com", subject: "Renewal", html: "<p>hi</p>" });
    expect(result).toEqual({ ok: true, id: "req_1" });
    const { url, init, body } = lastRequest();
    expect(url).toBe("https://cpaas.zoho.in/v1.1/email");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Zoho-enczapikey live-token-abc123",
      "Content-Type": "application/json",
    });
    expect(body).toMatchObject({
      to: [{ email_address: { address: "user@example.com" } }],
      subject: "Renewal",
      htmlbody: "<p>hi</p>",
    });
  });

  it("strips the Zoho-enczapikey prefix the ZeptoMail dashboard adds to a pasted key", async () => {
    vi.stubEnv("ZEPTOMAIL_API_KEY", "Zoho-enczapikey live-token-abc123");
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(authHeader(lastRequest().init)).toBe("Zoho-enczapikey live-token-abc123");
  });

  it("also strips a pasted Bearer prefix", async () => {
    vi.stubEnv("ZEPTOMAIL_API_KEY", "Bearer live-token-abc123");
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(authHeader(lastRequest().init)).toBe("Zoho-enczapikey live-token-abc123");
  });

  it("falls back to the default sender when EMAIL_FROM is malformed", async () => {
    vi.stubEnv("EMAIL_FROM", "not-a-valid-address");
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(lastRequest().body.from).toEqual({ address: "alerts@getnayi.com", name: "Getnayi" });
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining("invalid EMAIL_FROM"),
      "not-a-valid-address"
    );
  });

  const fromCases: Array<[string, { address: string; name?: string }]> = [
    ["Getnayi <alerts@getnayi.com>", { address: "alerts@getnayi.com", name: "Getnayi" }],
    ['"Get Nayi" <alerts@getnayi.com>', { address: "alerts@getnayi.com", name: "Get Nayi" }],
    ["alerts@getnayi.com", { address: "alerts@getnayi.com" }],
    ["  <alerts@getnayi.com>", { address: "alerts@getnayi.com" }],
  ];

  it.each(fromCases)("parses EMAIL_FROM %s into the from object", async (from, expected) => {
    vi.stubEnv("EMAIL_FROM", from);
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(lastRequest().body.from).toEqual(expected);
  });

  it("falls back to the Getnayi sender when EMAIL_FROM is empty", async () => {
    vi.stubEnv("EMAIL_FROM", "");
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(lastRequest().body.from).toEqual({ address: "alerts@getnayi.com", name: "Getnayi" });
  });

  it("maps a non-2xx response to zeptomail_<status> and logs the failure body", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401, text: async () => "invalid api key", json: async () => ({}) });
    const result = await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(result).toEqual({ ok: false, error: "zeptomail_401" });
    expect(consoleErrorSpy).toHaveBeenCalledWith("[email] zeptomail rejected:", 401, "invalid api key");
  });

  it("returns the failure message when fetch itself throws and logs it", async () => {
    fetchMock.mockRejectedValue(new Error("connect ETIMEDOUT"));
    const result = await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(result).toEqual({ ok: false, error: "connect ETIMEDOUT" });
    expect(consoleErrorSpy).toHaveBeenCalledWith("[email] send failed:", "connect ETIMEDOUT");
  });

  it("passes an abort timeout signal so hung requests never stall webhooks", async () => {
    fetchMock.mockImplementation((_url: unknown, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ request_id: "req_9" }) });
    });
    const result = await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(result).toEqual({ ok: true, id: "req_9" });
  });

  it("maps a non-Error rejection to network_error", async () => {
    fetchMock.mockRejectedValue("nope");
    const result = await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(result).toEqual({ ok: false, error: "network_error" });
  });

  it("still reports success when the response body is unreadable", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("bad json");
      },
    });
    const result = await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(result.ok).toBe(true);
    expect(result.id).toBeUndefined();
  });

  it("accepts the live 201 EM_104 acceptance receipt without complaint", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        request_id: "req_2",
        data: [{ code: "EM_104", additional_info: [], message: "Email request received" }],
        message: "OK",
        object: "email",
      }),
    });
    const result = await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(result).toEqual({ ok: true, id: "req_2" });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("logs a non-accept disposition code on a 2xx but still reports transport success", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        request_id: "req_3",
        data: [{ code: "EM_999", message: "unexpected state" }],
      }),
    });
    const result = await sendEmail({ to: "a@b.c", subject: "s", html: "<p>h</p>" });
    expect(result).toEqual({ ok: true, id: "req_3" });
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[email] zeptomail non-accept disposition:",
      "EM_999",
      "unexpected state",
      "req_3"
    );
  });
});
