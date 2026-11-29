export const FEATURE_FLAG_NAMES = ["feed.rail", "feed.dock", "upload.tus"] as const;

export type FeatureFlagName = (typeof FEATURE_FLAG_NAMES)[number];

export function isFeatureEnabled(
  name: string,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!(FEATURE_FLAG_NAMES as readonly string[]).includes(name)) return false;
  const entries = (env.FEATURE_FLAGS ?? "").split(",").map((entry) => {
    const separator = entry.indexOf("=");
    if (separator < 0) return [entry.trim(), ""];
    return [entry.slice(0, separator).trim(), entry.slice(separator + 1).trim()];
  });
  const match = entries.find(([key]) => key === name);
  return match?.[1] === "1" || match?.[1] === "true";
}
