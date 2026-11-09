import { describe, expect, it } from "vitest";
import { createHlsConfig, HLS_CONFIG_DEFAULTS, hlsConfigForNetwork } from "./hls-config";

describe("createHlsConfig", () => {
  it("exposes sane conservative defaults", () => {
    expect(HLS_CONFIG_DEFAULTS).toMatchObject({
      enableWorker: true,
      lowLatencyMode: false,
      backBufferLength: 30,
      maxBufferLength: 30,
      maxMaxBufferLength: 60,
      startLevel: -1,
      capLevelToPlayerSize: true,
      abrEwmaDefaultEstimate: 500_000,
    });
  });
  it("returns a fresh object per call (no shared reference)", () => {
    const a = createHlsConfig();
    const b = createHlsConfig();
    expect(a).not.toBe(b);
    expect(a).toEqual(b);
  });
  it("merges overrides without mutating defaults", () => {
    const cfg = createHlsConfig({ lowLatencyMode: true, backBufferLength: 10 });
    expect(cfg.lowLatencyMode).toBe(true);
    expect(cfg.backBufferLength).toBe(10);
    expect(cfg.capLevelToPlayerSize).toBe(true);
    expect(HLS_CONFIG_DEFAULTS.lowLatencyMode).toBe(false);
    expect(HLS_CONFIG_DEFAULTS.backBufferLength).toBe(30);
  });
});

describe("hlsConfigForNetwork", () => {
  it("starts low on slow-2g / 2g", () => {
    expect(hlsConfigForNetwork({ effectiveType: "slow-2g" })).toEqual({ startLevel: 0 });
    expect(hlsConfigForNetwork({ effectiveType: "2g" })).toEqual({ startLevel: 0 });
  });
  it("starts low below 0.6 Mbps regardless of label", () => {
    expect(hlsConfigForNetwork({ effectiveType: "3g", downlinkMbps: 0.4 })).toEqual({ startLevel: 0 });
  });
  it("lets ABR auto-start on healthy networks", () => {
    expect(hlsConfigForNetwork({ effectiveType: "4g", downlinkMbps: 8 })).toEqual({});
    expect(hlsConfigForNetwork({})).toEqual({});
  });
});
