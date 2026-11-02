import { describe, expect, it } from "vitest";
import {
  getNotificationTypeSpec,
  isFcmDataPayload,
  normalizeNotificationType,
} from "./types";

describe("normalizeNotificationType", () => {
  it("uppercases and trims", () => {
    expect(normalizeNotificationType(" like ")).toBe("LIKE");
    expect(normalizeNotificationType(null)).toBe("SYSTEM");
    expect(normalizeNotificationType("")).toBe("SYSTEM");
  });

  it("aliases LEGAL to POLICY_UPDATE", () => {
    expect(normalizeNotificationType("LEGAL")).toBe("POLICY_UPDATE");
  });
});

describe("getNotificationTypeSpec", () => {
  it("knows canonical types", () => {
    expect(getNotificationTypeSpec("LIKE").preferenceKey).toBe("likes");
    expect(getNotificationTypeSpec("SECURITY").priority).toBe("high");
    expect(getNotificationTypeSpec("SECURITY").pushEligible).toBe(true);
  });

  it("falls back for unknown types without dropping push eligibility", () => {
    const spec = getNotificationTypeSpec("NEW_TYPE");
    expect(spec.canonical).toBe("NEW_TYPE");
    expect(spec.pushEligible).toBe(true);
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
