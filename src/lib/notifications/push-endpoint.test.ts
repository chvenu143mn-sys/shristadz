import { describe, expect, it } from "vitest";
import { validatePushEndpoint } from "./push-endpoint";

describe("validatePushEndpoint", () => {
  it("accepts the real services, including regional subdomains", () => {
    expect(validatePushEndpoint("https://fcm.googleapis.com/fcm/send/abc").ok).toBe(true);
    expect(
      validatePushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc").ok
    ).toBe(true);
    expect(validatePushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=abc").ok).toBe(true);
    expect(validatePushEndpoint("https://web.push.apple.com/abc").ok).toBe(true);
  });

  it("rejects cloud metadata and other IP literals (the SSRF case)", () => {
    expect(validatePushEndpoint("https://169.254.169.254/latest/meta-data/")).toEqual({
      ok: false,
      reason: "ip_literal",
    });
    expect(validatePushEndpoint("https://127.0.0.1:8080/x").ok).toBe(false);
    expect(validatePushEndpoint("https://[::1]/x").ok).toBe(false);
  });

  it("rejects arbitrary hosts even when they look plausible", () => {
    expect(validatePushEndpoint("https://evil.com/push").reason).toBe("host_not_allowed");
    expect(validatePushEndpoint("https://fcm.googleapis.com.evil.com/x").reason).toBe(
      "host_not_allowed"
    );
    expect(validatePushEndpoint("https://internal.corp.local/x").reason).toBe("host_not_allowed");
  });

  it("rejects non-https and scheme smuggling", () => {
    expect(validatePushEndpoint("http://fcm.googleapis.com/x").reason).toBe("not_https");
    expect(validatePushEndpoint("file:///etc/passwd").reason).toBe("not_https");
    expect(validatePushEndpoint("gopher://fcm.googleapis.com/x").reason).toBe("not_https");
  });

  it("rejects embedded credentials", () => {
    expect(validatePushEndpoint("https://user:pass@fcm.googleapis.com/x").reason).toBe(
      "has_credentials"
    );
  });

  it("rejects junk input", () => {
    expect(validatePushEndpoint(null).reason).toBe("not_a_string");
    expect(validatePushEndpoint(123).reason).toBe("not_a_string");
    expect(validatePushEndpoint("not a url").reason).toBe("unparseable");
    expect(validatePushEndpoint(`https://fcm.googleapis.com/${"a".repeat(2100)}`).reason).toBe(
      "too_long"
    );
  });

  it("is not fooled by a trailing-dot hostname", () => {
    // "fcm.googleapis.com." is a different DNS name; suffix matching still
    // requires the separator, so this must not silently pass as allowed.
    const r = validatePushEndpoint("https://evil.com./x");
    expect(r.ok).toBe(false);
  });
});
