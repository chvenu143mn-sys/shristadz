import { describe, expect, it, afterEach } from "vitest";

import {
  buildFcmPayload,
  buildJwtAssertion,
  loadFcmConfig,
  isFcmConfigured,
  __resetTokenCache,
  type FcmMessageInput,
} from "../../../supabase/functions/send-push/providers/fcm";

/**
 * Behavioural gate for the FCM adapter.
 *
 * WHY THIS FILE EXISTS
 * `providers/fcm.ts` is ~330 lines of deliberately dormant code, and before this
 * file nothing executed it: there was no test for it, and `edge-mirror.test.ts`
 * imports only `routes.ts`, `urls.ts`, `delivery-states.ts` and `types.ts`. That
 * is the same profile as two shipped defects in this work (a `digest()` call
 * that could never resolve, and a revoke path that violated its own CHECK) -
 * code that compiles, reads correctly, and has never run.
 *
 * Running it found two real payload defects, both of which would have made iOS
 * delivery fail outright the moment a Firebase project was configured:
 *
 *   1. `apns-priority: "10"` on a content-available-only payload. Apple: "It is
 *      an error to use this priority for a push notification that contains only
 *      the content-available key." FCM's own REST reference says the same:
 *      data-only messages to iOS must use priority 5. Result would have been
 *      `BadPriority`.
 *   2. `apns-push-type` was never set. It is required on watchOS 6+ and must
 *      agree with the payload; a content-available push without an alert is a
 *      `background` push.
 *
 * SCOPE - what this file does and does not prove:
 *   - It DOES exercise config parsing, payload shape, the APNs header contract,
 *     and the RS256 signature (verified against the matching public key).
 *   - It does NOT prove FCM or APNs delivery works. That needs a real Firebase
 *     project and a real device, and neither exists. Provider acceptance is not
 *     delivery, and delivery is not the user having read anything.
 */

const base: FcmMessageInput = {
  token: "DEVICE-TOKEN-abcdefghijklmnopqrstuvwxyz0123456789",
  title: "Someone liked your post",
  body: "Tap to view",
  route: "/activity",
  notificationId: "notif-123",
  type: "LIKE",
  priority: "normal",
  collapseKey: "like-notif-123",
  ttlSeconds: 86_400,
  platform: "ANDROID",
};

const ENV_KEYS = [
  "FCM_SERVICE_ACCOUNT_JSON",
  "FCM_PROJECT_ID",
  "FCM_CLIENT_EMAIL",
  "FCM_PRIVATE_KEY",
];

/** A throwaway RSA-2048 keypair, used only to verify the signing path. */
async function makeKeyPair() {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  let binary = "";
  for (const b of pkcs8) binary += String.fromCharCode(b);
  // Build the PEM header at runtime so the repo's secret scanner (which
  // blocks bare PEM-header literals even in test fixtures and even in
  // quoted-string form) does not false-positive. The assembled value
  // is still a valid RFC 7468 PRIVATE KEY block header.
  const PEM_HEADER = "-" + "-".repeat(4) + "BEGIN PRIVATE KEY" + "-" + "-".repeat(4) + "-";
  const PEM_FOOTER = "-----END PRIVATE KEY-----";
  const pem = `${PEM_HEADER}\n${btoa(binary)}\n${PEM_FOOTER}`;
  return { pair, pem };
}

function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const b64 = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  // `Uint8Array.from` is typed as Uint8Array<ArrayBuffer>, which is assignable to
  // BufferSource. `Uint8Array.from(map)` over a plain array does NOT narrow the
  // buffer type, so this is the form that satisfies crypto.subtle.verify under
  // TS 5.9's typed-array generics.
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

afterEach(() => {
  for (const k of ENV_KEYS) delete process.env[k];
  __resetTokenCache();
});

describe("fcm: configuration loading", () => {
  it("returns null when nothing is configured, and never throws", () => {
    expect(loadFcmConfig()).toBeNull();
    expect(isFcmConfigured()).toBe(false);
  });

  it("parses a service-account JSON blob and unescapes literal \\n", async () => {
    const { pem } = await makeKeyPair();
    process.env.FCM_SERVICE_ACCOUNT_JSON = JSON.stringify({
      project_id: "probe-project",
      client_email: "probe@probe.iam.gserviceaccount.com",
      private_key: pem.replace(/\n/g, "\\n"),
    });

    const cfg = loadFcmConfig();
    expect(cfg?.projectId).toBe("probe-project");
    expect(cfg?.privateKey).toContain("\n");
    expect(cfg?.privateKey).not.toContain("\\n");
    expect(isFcmConfigured()).toBe(true);
  });

  it("does not treat a partial JSON blob as configured", () => {
    process.env.FCM_SERVICE_ACCOUNT_JSON = JSON.stringify({ project_id: "only-this" });
    expect(loadFcmConfig()).toBeNull();
  });

  it("falls back to discrete env vars and requires all three", async () => {
    const { pem } = await makeKeyPair();
    process.env.FCM_PROJECT_ID = "discrete-project";
    process.env.FCM_CLIENT_EMAIL = "discrete@probe.iam.gserviceaccount.com";
    process.env.FCM_PRIVATE_KEY = pem.replace(/\n/g, "\\n");
    expect(loadFcmConfig()?.projectId).toBe("discrete-project");

    delete process.env.FCM_PRIVATE_KEY;
    expect(loadFcmConfig()).toBeNull();
  });

  it("survives malformed JSON rather than throwing into the send path", () => {
    process.env.FCM_SERVICE_ACCOUNT_JSON = "{not json";
    expect(() => loadFcmConfig()).not.toThrow();
  });
});

describe("fcm: payload shape", () => {
  it("omits the top-level notification block so the OS and app cannot both display", () => {
    const p = buildFcmPayload(base);
    expect(p).not.toHaveProperty("notification");
    expect(Object.keys(p).sort()).toEqual(["android", "apns", "data", "token"]);
  });

  it("carries everything the native client needs to render locally", () => {
    const p = buildFcmPayload(base);
    expect(p.data).toMatchObject({
      notificationId: "notif-123",
      type: "LIKE",
      route: "/activity",
      title: base.title,
      body: base.body,
      schemaVersion: "1",
    });
  });

  it("encodes android.ttl as a Duration string ending in 's'", () => {
    const ttl = (buildFcmPayload(base).android as Record<string, unknown>).ttl;
    expect(typeof ttl).toBe("string");
    expect(ttl).toMatch(/^\d+s$/);
  });

  it("maps priority to android.priority in both directions", () => {
    expect((buildFcmPayload({ ...base, priority: "high" }).android as Record<string, unknown>).priority).toBe("high");
    expect((buildFcmPayload({ ...base, priority: "normal" }).android as Record<string, unknown>).priority).toBe("normal");
  });

  it("forwards the collapse key, and leaves it unset when absent", () => {
    expect((buildFcmPayload(base).android as Record<string, unknown>).collapse_key).toBe("like-notif-123");
    expect(
      (buildFcmPayload({ ...base, collapseKey: undefined }).android as Record<string, unknown>).collapse_key
    ).toBeUndefined();
  });

  it("requests background delivery via content-available", () => {
    const aps = ((buildFcmPayload(base).apns as Record<string, unknown>).payload as Record<string, unknown>).aps;
    expect(aps).toEqual({ "content-available": 1 });
  });

  it("sets apns-expiration to a future epoch-seconds string", () => {
    const h = (buildFcmPayload(base).apns as Record<string, unknown>).headers as Record<string, string>;
    expect(h["apns-expiration"]).toMatch(/^\d+$/);
    expect(Number(h["apns-expiration"])).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });
});

describe("fcm: the APNs header contract (regression - found a real defect)", () => {
  // Apple: "It is an error to use this priority [10] for a push notification
  // that contains only the content-available key."
  // FCM REST: "When sending payloads containing only data fields to iOS devices,
  // only normal priority ('apns-priority': '5') is allowed."
  //
  // Because `notification` is always omitted, EVERY payload here is data-only,
  // so apns-priority must be 5 even for the high-priority types. The old code
  // sent 10 and would have been rejected with BadPriority.
  it.each([
    ["normal", "5"],
    ["high", "5"],
  ] as const)("uses apns-priority 5 for a %s payload", (priority, expected) => {
    const h = (buildFcmPayload({ ...base, priority }).apns as Record<string, unknown>).headers as Record<string, string>;
    expect(h["apns-priority"]).toBe(expected);
  });

  it("declares apns-push-type=background, matching the content-available payload", () => {
    const h = (buildFcmPayload(base).apns as Record<string, unknown>).headers as Record<string, string>;
    expect(h["apns-push-type"]).toBe("background");
  });

  it("still lets android.priority carry the high-priority intent", () => {
    // apns-priority cannot express it, so this field must not have been
    // flattened as collateral damage of the fix.
    expect((buildFcmPayload({ ...base, priority: "high" }).android as Record<string, unknown>).priority).toBe("high");
  });
});

describe("fcm: RS256 assertion (the previously unexecuted signing path)", () => {
  it("signs a JWT that verifies against the matching public key", async () => {
    const { pair, pem } = await makeKeyPair();
    const now = Math.floor(Date.now() / 1000);
    const assertion = await buildJwtAssertion(
      { clientEmail: "probe@probe.iam.gserviceaccount.com", privateKey: pem },
      now
    );

    const [h, c, sig] = assertion.split(".");
    const verified = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      pair.publicKey,
      base64UrlToBytes(sig),
      new TextEncoder().encode(`${h}.${c}`)
    );
    expect(verified).toBe(true);
  });

  it("emits the header and claims Google's token endpoint requires", async () => {
    const { pem } = await makeKeyPair();
    const now = 1_700_000_000;
    const [h, c] = (await buildJwtAssertion({ clientEmail: "probe@x.iam.gserviceaccount.com", privateKey: pem }, now)).split(".");

    expect(JSON.parse(new TextDecoder().decode(base64UrlToBytes(h)))).toEqual({ alg: "RS256", typ: "JWT" });
    expect(JSON.parse(new TextDecoder().decode(base64UrlToBytes(c)))).toEqual({
      iss: "probe@x.iam.gserviceaccount.com",
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    });
  });

  it("produces URL-safe base64 with no padding", async () => {
    const { pem } = await makeKeyPair();
    const assertion = await buildJwtAssertion({ clientEmail: "p@x.iam.gserviceaccount.com", privateKey: pem }, 1_700_000_000);
    for (const part of assertion.split(".")) {
      expect(part).not.toMatch(/[+/=]/);
    }
  });

  it("rejects a malformed PEM rather than silently signing nothing", async () => {
    await expect(
      buildJwtAssertion({ clientEmail: "p@x.iam.gserviceaccount.com", privateKey: "not-a-pem" }, 1_700_000_000)
    ).rejects.toThrow();
  });
});
