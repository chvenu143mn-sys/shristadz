import { describe, expect, it } from "vitest";
import { isConstrainedNetwork } from "./network-quality";

describe("isConstrainedNetwork", () => {
  it("treats an unknown connection as unconstrained", () => {
    expect(isConstrainedNetwork({})).toBe(false);
  });

  it("honours Save-Data even on a fast connection", () => {
    expect(isConstrainedNetwork({ saveData: true, effectiveType: "4g", downlinkMbps: 10 })).toBe(true);
  });

  it("constrains 2G and slow-2G", () => {
    expect(isConstrainedNetwork({ effectiveType: "slow-2g" })).toBe(true);
    expect(isConstrainedNetwork({ effectiveType: "2g" })).toBe(true);
  });

  it("does not constrain 3G or 4G on their label alone", () => {
    expect(isConstrainedNetwork({ effectiveType: "3g" })).toBe(false);
    expect(isConstrainedNetwork({ effectiveType: "4g" })).toBe(false);
  });

  it("constrains measured downlink at or below 0.3 Mbps", () => {
    expect(isConstrainedNetwork({ downlinkMbps: 0.3 })).toBe(true);
    expect(isConstrainedNetwork({ downlinkMbps: 0.05 })).toBe(true);
    expect(isConstrainedNetwork({ downlinkMbps: 1.5 })).toBe(false);
  });

  it("ignores a non-finite downlink reading", () => {
    expect(isConstrainedNetwork({ downlinkMbps: Number.POSITIVE_INFINITY })).toBe(false);
    expect(isConstrainedNetwork({ downlinkMbps: Number.NaN })).toBe(false);
  });
});
