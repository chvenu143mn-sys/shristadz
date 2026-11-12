import { describe, expect, it } from "vitest";
import {
  getNotificationTypeSpec,
  isFcmDataPayload,
  normalizeNotificationType,
} from "./types";

describe("normalizeNotificationType", () => {
  it("uppercases canonical types", () => {
    expect(normalizeNotificationType("SECURITY")).toBe("SECURITY");
    expect(normalizeNotificationType("security")).toBe("SECURITY");
  });

  it("maps the two lowercase live aliases", () => {
    expect(normalizeNotificationType("broadcast")).toBe("BROADCAST");
    expect(normalizeNotificationType("legal")).toBe("POLICY_UPDATE");
  });

  it("survives null and whitespace", () => {
    expect(normalizeNotificationType(null)).toBe("SYSTEM");
    expect(normalizeNotificationType("")).toBe("SYSTEM");
    expect(normalizeNotificationType("  like  ")).toBe("LIKE");
  });
});

describe("getNotificationTypeSpec", () => {
  it("keeps legacy types push-eligible", () => {
    // broadcast + legal account for most live rows; dropping push for them
    // would silently stop delivering the two highest-volume types.
    expect(getNotificationTypeSpec("broadcast").pushEligible).toBe(true);
    expect(getNotificationTypeSpec("legal").pushEligible).toBe(true);
  });

  it("gives security a long TTL and high priority", () => {
    const s = getNotificationTypeSpec("SECURITY");
    expect(s.priority).toBe("high");
    expect(s.defaultTtlSeconds).toBeGreaterThan(86400);
  });

  it("makes likes short-lived", () => {
    expect(getNotificationTypeSpec("LIKE").defaultTtlSeconds).toBeLessThanOrEqual(86400);
  });

  it("returns a safe spec for an unknown type", () => {
    const s = getNotificationTypeSpec("SOMETHING_NEW");
    expect(s.canonical).toBe("SOMETHING_NEW");
    expect(s.preferenceKey).toBeNull();
    expect(s.pushEligible).toBe(true);
  });

  it("maps legal to the legal_updates_push preference", () => {
    expect(getNotificationTypeSpec("legal").preferenceKey).toBe("legal_updates_push");
  });
});

describe("isFcmDataPayload", () => {
  it("accepts the server payload shape", () => {
    const payload = {
      notificationId: "n1",
      type: "LIKE",
      route: "/video/abc",
      title: "T",
      body: "B",
      schemaVersion: "1",
    };
    expect(isFcmDataPayload(payload)).toBe(true);
  });

  it("rejects old schema versions and junk", () => {
    expect(isFcmDataPayload({ ...{}, schemaVersion: "0" })).toBe(false);
    expect(isFcmDataPayload("nope")).toBe(false);
    expect(isFcmDataPayload(null)).toBe(false);
  });
});
