import type { Config } from "@playwright/test";

/**
 * Dev-mode Next.js compiles each route on first request (one heavy page can take minutes on
 * OneDrive-backed filesystems). Warm the expensive routes once so tests never pay cold-compile cost.
 */
export default async function globalSetup(config: Config) {
  const baseUrl =
    (config.projects?.[0]?.use as { baseURL?: string } | undefined)?.baseURL ?? "http://localhost:3000";
  const warm = async (path: string) => {
    const started = Date.now();
    try {
      const res = await fetch(baseUrl + path, { signal: AbortSignal.timeout(240_000) });
      console.log(`[warm] ${path} -> ${res.status} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
      return res;
    } catch (err) {
      console.warn(`[warm] ${path} failed: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  };

  await warm("/feed");
  await warm("/feed?tab=following");
  await warm("/become-creator");

  const feedRes = await warm("/api/feed?limit=1");
  if (feedRes?.ok) {
    const feed = (await feedRes.json()) as { videos?: Array<{ id: string }> };
    const id = feed.videos?.[0]?.id;
    if (id) {
      await warm(`/video/${id}`);
      await warm(`/api/videos/${id}`);
    }
  }
}
