import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("optimizedImageUrl", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_BUNNY_STORAGE_CDN_HOSTNAME", "x");
    vi.stubEnv("NEXT_PUBLIC_BUNNY_STORAGE_IMAGE_CDN", "shristyz.b-cdn.net");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  it("emits format=webp by default", async () => {
    const { optimizedImageUrl } = await import("./image");
    const u = optimizedImageUrl("https://x/avatars/a.jpg", { width: 100 });
    expect(u).toContain("format=webp");
  });
});
