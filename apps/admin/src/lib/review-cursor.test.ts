import { describe, expect, it } from "vitest";
import {
  encodeReportCursor,
  encodeVideoCursor,
  parseReportCursor,
  parseVideoCursor,
  reportAfterFilter,
  videoAfterFilter,
  videoBeforeFilter,
} from "./review-cursor";

const ID_A = "11111111-1111-1111-1111-111111111111";
const ID_B = "22222222-2222-2222-2222-222222222222";
const AT = "2026-11-25T05:53:41.55";

describe("review cursors", () => {
  it("round-trips a video cursor", () => {
    const cursor = { riskScore: 42, createdAt: AT, id: ID_A };
    expect(parseVideoCursor(encodeVideoCursor(cursor))).toEqual({ ok: true, value: cursor });
  });

  it("round-trips a report cursor", () => {
    const cursor = { createdAt: AT, id: ID_B };
    expect(parseReportCursor(encodeReportCursor(cursor))).toEqual({ ok: true, value: cursor });
  });

  it("treats a missing cursor as the first page", () => {
    expect(parseVideoCursor(null)).toEqual({ ok: true, value: null });
    expect(parseReportCursor("")).toEqual({ ok: true, value: null });
  });

  it("rejects garbage and non-JSON payloads", () => {
    expect(parseVideoCursor("not-base64!!")).toEqual({ ok: false });
    expect(parseVideoCursor(Buffer.from("hello", "utf8").toString("base64url"))).toEqual({ ok: false });
  });

  it("rejects a cursor whose timestamp could inject filter syntax", () => {
    const forged = Buffer.from(
      JSON.stringify({ riskScore: 10, createdAt: "2026-01-01T00:00:00,id.eq.x", id: ID_A }),
      "utf8"
    ).toString("base64url");
    expect(parseVideoCursor(forged)).toEqual({ ok: false });
  });

  it("rejects out-of-range scores and malformed ids", () => {
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
    expect(parseVideoCursor(encode({ riskScore: 101, createdAt: AT, id: ID_A }))).toEqual({ ok: false });
    expect(parseVideoCursor(encode({ riskScore: 1.5, createdAt: AT, id: ID_A }))).toEqual({ ok: false });
    expect(parseVideoCursor(encode({ riskScore: 10, createdAt: AT, id: "drop-table" }))).toEqual({ ok: false });
  });

  it("accepts timestamps with a zone offset", () => {
    const cursor = { riskScore: 0, createdAt: "2026-11-25T05:53:41.55+00:00", id: ID_A };
    expect(parseVideoCursor(encodeVideoCursor(cursor))).toEqual({ ok: true, value: cursor });
  });

  it("builds the after-filter for the full tuple", () => {
    expect(videoAfterFilter({ riskScore: 7, createdAt: AT, id: ID_A })).toBe(
      `riskScore.lt.7,and(riskScore.eq.7,createdAt.gt.${AT}),and(riskScore.eq.7,createdAt.eq.${AT},id.gt.${ID_A})`
    );
  });

  it("builds the before-filter as the mirror image", () => {
    expect(videoBeforeFilter({ riskScore: 7, createdAt: AT, id: ID_A })).toBe(
      `riskScore.gt.7,and(riskScore.eq.7,createdAt.lt.${AT}),and(riskScore.eq.7,createdAt.eq.${AT},id.lt.${ID_A})`
    );
  });

  it("builds the report after-filter on creation order", () => {
    expect(reportAfterFilter({ createdAt: AT, id: ID_B })).toBe(
      `createdAt.lt.${AT},and(createdAt.eq.${AT},id.lt.${ID_B})`
    );
  });
});
