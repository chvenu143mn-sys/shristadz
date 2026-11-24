import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("optimizedImageUrl", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_BUNNY_STORAGE_CDN_HOSTNAME", "x");
    vi.stubEnv("NEXT_PUBLIC_BUNNY_STORAGE_IMAGE_CDN", "getnayi-images.b-cdn.net");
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

describe("responsiveSrcSet", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_BUNNY_STORAGE_CDN_HOSTNAME", "x");
    vi.stubEnv("NEXT_PUBLIC_BUNNY_STORAGE_IMAGE_CDN", "getnayi-images.b-cdn.net");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  it("emits width descriptors at the requested widths", async () => {
    const { responsiveSrcSet } = await import("./image");
    const set = responsiveSrcSet("https://x/thumbnails/t.jpg", { widths: [320, 640, 960], quality: 85 });
    expect(set).toContain("320w");
    expect(set).toContain("640w");
    expect(set).toContain("960w");
    expect((set.match(/width=/g) ?? []).length).toBe(3);
    expect(set).toContain("quality=85");
  });
});
