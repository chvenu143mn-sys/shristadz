import { describe, expect, it } from "vitest";
import {
  DEFAULT_VIDEO_FILTER,
  isVideoFilterActive,
  parseVideoFilter,
  videoFilterParams,
  videoStatusList,
  type VideoFilter,
} from "./review-filter";

const parse = (query: string) => parseVideoFilter(new URLSearchParams(query));

function value(query: string): VideoFilter {
  const parsed = parse(query);
  if (!parsed.ok) throw new Error(`expected ok, got ${parsed.error}`);
  return parsed.value;
}

describe("parseVideoFilter", () => {
  it("defaults to the whole queue", () => {
    expect(parse("")).toEqual({ ok: true, value: DEFAULT_VIDEO_FILTER });
  });

  it("reads the status filter case-insensitively", () => {
    expect(value("status=pending").status).toBe("pending");
    expect(value("status=FLAGGED").status).toBe("flagged");
  });

  it("rejects an unknown status instead of falling back to all", () => {
    expect(parse("status=published").ok).toBe(false);
    expect(parse("status=").ok).toBe(false);
  });

  it("accepts any integer risk bound from 0 to 100", () => {
    expect(value("minRisk=0").minRisk).toBe(0);
    expect(value("minRisk=55").minRisk).toBe(55);
    expect(value("minRisk=100").minRisk).toBe(100);
  });

  it("rejects a risk bound that is not an exact integer", () => {
    for (const raw of ["101", "-1", "1.5", "1e3", "abc", "", " 60"]) {
      expect(parse(`minRisk=${encodeURIComponent(raw)}`).ok).toBe(false);
    }
  });

  it("reads the duplicates toggle", () => {
    expect(value("duplicates=1").duplicatesOnly).toBe(true);
    expect(value("duplicates=0").duplicatesOnly).toBe(false);
  });

  it("rejects a duplicates value that is not 0 or 1", () => {
    expect(parse("duplicates=true").ok).toBe(false);
    expect(parse("duplicates=").ok).toBe(false);
  });
});

describe("videoStatusList", () => {
  it("narrows to one status, or keeps both for all", () => {
    expect(videoStatusList({ ...DEFAULT_VIDEO_FILTER, status: "pending" })).toEqual(["PENDING"]);
    expect(videoStatusList({ ...DEFAULT_VIDEO_FILTER, status: "flagged" })).toEqual(["FLAGGED"]);
    expect(videoStatusList(DEFAULT_VIDEO_FILTER)).toEqual(["PENDING", "FLAGGED"]);
  });

  it("returns null when the filter replaces the status predicate", () => {
    expect(videoStatusList({ ...DEFAULT_VIDEO_FILTER, status: "auto-published" })).toBeNull();
    expect(videoStatusList({ ...DEFAULT_VIDEO_FILTER, status: "reupload" })).toBeNull();
  });
});

describe("auto-published and reupload filters", () => {
  it("parses both new status tokens", () => {
    expect(value("status=auto-published").status).toBe("auto-published");
    expect(value("status=reupload").status).toBe("reupload");
  });

  it("accepts sampled=1 only while the auto-published filter is on", () => {
    expect(value("status=auto-published&sampled=1").sampledOnly).toBe(true);
    expect(parse("sampled=1").ok).toBe(false);
    expect(parse("status=pending&sampled=1").ok).toBe(false);
    expect(parse("status=reupload&sampled=1").ok).toBe(false);
  });

  it("accepts sampled=0 with any status", () => {
    expect(value("sampled=0").sampledOnly).toBe(false);
    expect(value("status=pending&sampled=0").sampledOnly).toBe(false);
  });

  it("rejects a sampled value that is not 0 or 1", () => {
    expect(parse("status=auto-published&sampled=true").ok).toBe(false);
    expect(parse("status=auto-published&sampled=").ok).toBe(false);
  });
});

describe("isVideoFilterActive", () => {
  it("is false for defaults and true for any narrowing", () => {
    expect(isVideoFilterActive(DEFAULT_VIDEO_FILTER)).toBe(false);
    expect(isVideoFilterActive({ ...DEFAULT_VIDEO_FILTER, status: "flagged" })).toBe(true);
    expect(isVideoFilterActive({ ...DEFAULT_VIDEO_FILTER, minRisk: 30 })).toBe(true);
    expect(isVideoFilterActive({ ...DEFAULT_VIDEO_FILTER, duplicatesOnly: true })).toBe(true);
    expect(isVideoFilterActive({ ...DEFAULT_VIDEO_FILTER, sampledOnly: true })).toBe(true);
  });
});

describe("videoFilterParams", () => {
  it("omits defaults so the queued request stays the same URL", () => {
    expect(videoFilterParams(DEFAULT_VIDEO_FILTER)).toEqual({});
  });

  it("round-trips through the parser", () => {
    const filter: VideoFilter = {
      status: "flagged",
      minRisk: 60,
      duplicatesOnly: true,
      sampledOnly: false,
    };
    const params = new URLSearchParams(videoFilterParams(filter));
    expect(parseVideoFilter(params)).toEqual({ ok: true, value: filter });
  });

  it("round-trips the sampled toggle", () => {
    const filter: VideoFilter = {
      status: "auto-published",
      minRisk: 0,
      duplicatesOnly: false,
      sampledOnly: true,
    };
    expect(videoFilterParams(filter)).toEqual({ status: "auto-published", sampled: "1" });
    const params = new URLSearchParams(videoFilterParams(filter));
    expect(parseVideoFilter(params)).toEqual({ ok: true, value: filter });
  });
});
