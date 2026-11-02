import { describe, it, expect, vi, afterEach } from "vitest";
import { sha1Hex, parseRange, isBreachedPassword, BREACHED_PASSWORD_ERROR } from "./password-breach";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("sha1Hex", () => {
  it("matches the published SHA-1 vector for 'password'", async () => {
    expect(await sha1Hex("password")).toBe("5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8");
  });

  it("returns 40 uppercase hex chars for an arbitrary password", async () => {
    const hex = await sha1Hex("Sunset-Ridge-42");
    expect(hex).toMatch(/^[0-9A-F]{40}$/);
  });
});

describe("parseRange", () => {
  const line1 = "1E4C9B93F3F0682250B6CF8331B7EE68FD8:12345";
  const line2 = "AAAABBBBCCCCDDDDEEEEFFFF0000111122223333:0";
  const body = `${line1}\r\n${line2}\r\n`;

  it("finds the count for a matching suffix", () => {
    expect(parseRange(body, "1E4C9B93F3F0682250B6CF8331B7EE68FD8")).toBe(12345);
  });

  it("matches case-insensitively", () => {
    expect(parseRange(body, "1e4c9b93f3f0682250b6cf8331b7ee68fd8")).toBe(12345);
  });

  it("returns 0 when the suffix is not in the range", () => {
    expect(parseRange(body, "9999999999999999999999999999999999999999")).toBe(0);
  });

  it("returns 0 for an empty body", () => {
    expect(parseRange("", "1E4C9B93F3F0682250B6CF8331B7EE68FD8")).toBe(0);
  });

  it("ignores malformed lines instead of throwing", () => {
    const messy = "no-colon-here\r\n:12\r\nFFFF:oops\r\n" + line1;
    expect(parseRange(messy, "1E4C9B93F3F0682250B6CF8331B7EE68FD8")).toBe(12345);
    expect(parseRange(messy, "000000000000000000000000000000000000FFFF")).toBe(0);
  });

  it("treats the padded dummy rows HIBP returns as clean (count 0)", () => {
    expect(parseRange(line2, "AAAABBBBCCCCDDDDEEEEFFFF0000111122223333")).toBe(0);
  });
});

function stubFetch(handler: (url: string) => Promise<Response> | Response) {
  const spy = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => handler(String(input)));
  vi.stubGlobal("fetch", spy);
  return spy;
}

describe("isBreachedPassword", () => {
  it("returns true when the suffix appears in the range with a nonzero count", async () => {
    const hex = await sha1Hex("password");
    const spy = stubFetch(() => new Response(`${hex.slice(5)}:12345\r\n`, { status: 200 }));

    expect(await isBreachedPassword("password")).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("sends only the 5-char prefix  -  the rest of the hash never leaves the server", async () => {
    const hex = await sha1Hex("password");
    const spy = stubFetch(() => new Response(`${hex.slice(5)}:12345`, { status: 200 }));

    await isBreachedPassword("password");
    const url = String(spy.mock.calls[0][0]);
    expect(url.endsWith(`/${hex.slice(0, 5)}`)).toBe(true);
    expect(url).not.toContain(hex.slice(5));
  });

  it("returns false when the suffix is absent from the range", async () => {
    stubFetch(() => new Response("0000000000000000000000000000AABBCCDDEEFF:42\r\n", { status: 200 }));
    expect(await isBreachedPassword("password")).toBe(false);
  });

  it("fails open when the response is not ok", async () => {
    stubFetch(() => new Response("upstream boom", { status: 500 }));
    expect(await isBreachedPassword("password")).toBe(false);
  });

  it("fails open when the request rejects", async () => {
    stubFetch(() => Promise.reject(new Error("network down")));
    expect(await isBreachedPassword("password")).toBe(false);
  });

  it("fails open when the request exceeds the timeout", async () => {
    stubFetch(() => new Promise<Response>(() => {}));
    expect(await isBreachedPassword("password", 50)).toBe(false);
  });

  it("requests padded ranges so the response size leaks nothing", async () => {
    const spy = stubFetch(() => new Response("", { status: 200 }));
    await isBreachedPassword("password");
    const headers = spy.mock.calls[0][1]?.headers as unknown as Record<string, string>;
    expect(headers["Add-Padding"]).toBe("true");
  });
});

describe("BREACHED_PASSWORD_ERROR", () => {
  it("is a clean sentence a form can render directly", () => {
    expect(BREACHED_PASSWORD_ERROR).toBe(
      "That password has appeared in a data breach. Choose a different one."
    );
  });
});
