import { describe, expect, it } from "vitest";
import { validatePushEndpoint } from "./push-endpoint";

/**
 * Adversarial gate for the SSRF allowlist.
 *
 * WHY THIS EXISTS
 * `validatePushEndpoint` is the ONLY control preventing the sender from being
 * turned into a request-forgery primitive: the Edge Function issues a server-side
 * HTTP POST to whatever endpoint is stored in `push_subscriptions`, and the
 * subscribe route is reachable by any authenticated user. It was covered by 7
 * assertions, which is thin for a security control - and the previous gate
 * asserted the cases the author had already thought of, which is exactly how a
 * guard acquires a blind spot.
 *
 * This file attacks the function instead: it enumerates the standard
 * URL-parser-confusion and address-encoding tricks and asserts each is refused,
 * plus the legitimate endpoints that must keep working. Every entry in the
 * "must be refused" list is paired with the destination it would reach, so the
 * test documents the attack rather than just a status code.
 *
 * The allowlist form (suffix match with a separator requirement, rather than a
 * denylist of private ranges) is what makes this tractable: a new address space
 * or encoding is blocked by default. These assertions pin that property.
 */

describe("validatePushEndpoint: SSRF allowlist, adversarially", () => {
  describe("refuses alternate encodings of an address", () => {
    // Each of these is loopback or link-local written another way. The allowlist
    // refuses them by "not being an allowed host" rather than by recognising the
    // encoding, which is the property that generalises.
    it.each([
      ["decimal integer loopback", "https://2130706433/x"],
      ["hex octets", "https://0x7f.0.0.1/x"],
      ["octal octets", "https://0177.0.0.1/x"],
      ["short form 127.1", "https://127.1/x"],
      ["IPv4-mapped IPv6", "https://[::ffff:127.0.0.1]/x"],
      ["IPv6 loopback", "https://[::1]/x"],
      ["IPv6 unspecified", "https://[::]/x"],
      ["AWS metadata IP", "https://169.254.169.254/latest/meta-data/"],
      ["RFC1918 10.x", "https://10.0.0.1/x"],
      ["RFC1918 192.168.x", "https://192.168.0.1/x"],
      ["CGNAT 100.64.x", "https://100.64.0.1/x"],
    ])("refuses %s", (_label, endpoint) => {
      expect(validatePushEndpoint(endpoint).ok).toBe(false);
    });
  });

  describe("refuses hostname-confusion forms around an ALLOWED host", () => {
    // Every one of these contains the literal string of an allowlisted suffix.
    // A naive `includes()` or unanchored regex would accept all of them.
    it.each([
      ["prefix", "https://evilfcm.googleapis.com/x"],
      ["suffix", "https://fcm.googleapis.com.evil.com/x"],
      ["separator-less suffix", "https://fcm.googleapis.comevil.com/x"],
      ["host in path", "https://evil.com/fcm.googleapis.com/x"],
      ["authority confusion", "https://fcm.googleapis.com@evil.com/x"],
      ["trailing dot", "https://fcm.googleapis.com./x"],
      ["percent-encoded dot", "https://fcm.googleapis.com%2eevil.com/x"],
      ["percent-encoded @", "https://fcm.googleapis.com%40evil.com/x"],
      ["windows notify suffix", "https://notify.windows.com.evil.com/x"],
      ["apple suffix", "https://push.apple.com.evil.com/x"],
    ])("refuses %s", (_label, endpoint) => {
      expect(validatePushEndpoint(endpoint).ok).toBe(false);
    });
  });

  describe("refuses internal-service names and non-network schemes", () => {
    it.each([
      ["localhost", "https://localhost/x"],
      ["localhost with port", "https://localhost:3000/x"],
      ["docker host", "https://host.docker.internal/x"],
      ["kubernetes service", "https://kubernetes.default.svc/x"],
      ["GCP metadata alias", "https://metadata.google.internal/x"],
      ["AWS metadata alias", "https://instance-data/x"],
      ["corp internal", "https://internal.corp.local/x"],
      ["file scheme", "file:///etc/passwd"],
      ["data scheme", "data:text/html,<script>x</script>"],
      ["gopher scheme", "gopher://fcm.googleapis.com/x"],
      ["ssh scheme", "ssh://fcm.googleapis.com/x"],
      ["scheme-relative", "//fcm.googleapis.com/x"],
      ["plain http", "http://fcm.googleapis.com/x"],
    ])("refuses %s", (_label, endpoint) => {
      expect(validatePushEndpoint(endpoint).ok).toBe(false);
    });
  });

  describe("refuses control-character and parser-confusion payloads", () => {
    it("refuses a NUL byte smuggled into the host", () => {
      expect(validatePushEndpoint("https://fcm.googleapis.com\u0000.evil.com/x").ok).toBe(false);
    });

    it("refuses a URL containing a raw newline", () => {
      expect(validatePushEndpoint("https://evil.com\n/x").ok).toBe(false);
    });

    it("resolves a backslash authority-confusion payload to the ALLOWED host, not the decoy", () => {
      // WHATWG URL treats \ as a path separator in special schemes, so
      // `https://fcm.googleapis.com\@evil.com/x` has hostname fcm.googleapis.com
      // and path /@evil.com/x. The guard checks the PARSED hostname, which is
      // also what fetch() will use, so this is safe - and asserting `ok:false`
      // here (as this test first did) was simply wrong about the mechanism.
      // Pin the resolved destination, which is the property that matters.
      const u = new URL("https://fcm.googleapis.com\\@evil.com/x");
      expect(u.hostname).toBe("fcm.googleapis.com");
      expect(validatePushEndpoint("https://fcm.googleapis.com\\@evil.com/x").ok).toBe(true);
    });

    it("treats empty userinfo as absent and resolves to the allowed host", () => {
      // `https://@fcm.googleapis.com/x` has no username or password once parsed,
      // so the credentials check correctly does not fire and the destination is
      // the allowed host. Also safe; also initially mis-asserted.
      const u = new URL("https://@fcm.googleapis.com/x");
      expect(u.hostname).toBe("fcm.googleapis.com");
      expect(u.username).toBe("");
      expect(validatePushEndpoint("https://@fcm.googleapis.com/x").ok).toBe(true);
    });

    it("does reject an authority that genuinely resolves elsewhere", () => {
      // The contrast case, and the one that is a real attack: here the userinfo
      // is non-empty so credentials are detected, and the parser puts the decoy
      // in the HOST position.
      const u = new URL("https://fcm.googleapis.com@evil.com/x");
      expect(u.hostname).toBe("evil.com");
      expect(validatePushEndpoint("https://fcm.googleapis.com@evil.com/x").reason).toBe(
        "has_credentials"
      );
    });

    it("refuses an empty host", () => {
      expect(validatePushEndpoint("https:///x").ok).toBe(false);
    });
  });

  describe("still accepts every real push service (no false negatives)", () => {
    // A security control that breaks delivery is not a control, it is an outage.
    // These are the four engines that can deliver Web Push, with the regional
    // sharding each actually uses in production.
    it.each([
      ["Chrome/Brave/Opera/Edge (FCM)", "https://fcm.googleapis.com/fcm/send/abc"],
      ["Firefox (Mozilla autopush)", "https://updates.push.services.mozilla.com/wpush/v2/abc"],
      ["Mozilla plain host", "https://push.services.mozilla.com/x"],
      ["Edge (WNS regional)", "https://wns2-par02p.notify.windows.com/w/?token=abc"],
      ["WNS plain host", "https://notify.windows.com/x"],
      ["Safari (Apple)", "https://web.push.apple.com/abc"],
      ["Apple plain host", "https://push.apple.com/x"],
      ["Apple China", "https://push.apple.com.cn/x"],
    ])("accepts %s", (_label, endpoint) => {
      expect(validatePushEndpoint(endpoint)).toEqual({ ok: true });
    });

    it("accepts an uppercase host, since host comparison is case-insensitive", () => {
      expect(validatePushEndpoint("https://FCM.GOOGLEAPIS.COM/fcm/send/abc").ok).toBe(true);
    });
  });

  describe("reports a stable machine-readable reason", () => {
    // The reasons are logged, so they must be a closed set that names the cause
    // without echoing the endpoint.
    it.each([
      ["not_a_string", null],
      ["not_a_string", 42],
      ["too_long", "https://fcm.googleapis.com/" + "a".repeat(2100)],
      ["unparseable", "not a url"],
      ["not_https", "http://fcm.googleapis.com/x"],
      ["has_credentials", "https://user:pass@fcm.googleapis.com/x"],
      ["ip_literal", "https://127.0.0.1/x"],
      ["host_not_allowed", "https://evil.com/x"],
    ])("reports %s", (reason, input) => {
      expect(validatePushEndpoint(input)).toEqual({ ok: false, reason });
    });

    it("never echoes the endpoint in the result", () => {
      const secretish = "https://evil.com/very-secret-path-token";
      const r = validatePushEndpoint(secretish);
      expect(JSON.stringify(r)).not.toContain("very-secret-path-token");
      expect(JSON.stringify(r)).not.toContain("evil.com");
    });
  });
});
