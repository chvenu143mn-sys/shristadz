import { afterEach, describe, expect, it, vi } from "vitest";
import { getRedisRestConfig } from "./redis";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("PERF_TEST_MODE Redis guard", () => {
  it("refuses a non-loopback Redis URL in perf mode", () => {
    vi.stubEnv("PERF_TEST_MODE", "1");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://prod.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
    expect(() => getRedisRestConfig()).toThrow(/non-loopback/);
  });

  it("allows a loopback Redis URL in perf mode", () => {
    vi.stubEnv("PERF_TEST_MODE", "1");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "http://127.0.0.1:6390");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
    expect(getRedisRestConfig().url).toBe("http://127.0.0.1:6390");
  });

  it("does not interfere outside perf mode", () => {
    vi.stubEnv("PERF_TEST_MODE", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://prod.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
    expect(getRedisRestConfig().url).toBe("https://prod.upstash.io");
  });
});
