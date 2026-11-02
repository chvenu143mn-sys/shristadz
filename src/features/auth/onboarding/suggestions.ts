import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
  isReservedUsername,
} from "@/lib/validate";

const SUFFIXES = ["_", "hq", "02", "03"] as const;

function baseOf(candidate: string): string {
  return candidate.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24);
}

function legal(handle: string, exclude: string): boolean {
  return (
    handle !== exclude &&
    isReservedUsername(handle) === false &&
    handle.length >= USERNAME_MIN_LENGTH &&
    handle.length <= USERNAME_MAX_LENGTH &&
    USERNAME_PATTERN.test(handle)
  );
}

export function suggestUsernames(candidate: string): string[] {
  const base = baseOf(candidate);
  if (!USERNAME_PATTERN.test(base)) return [];
  const out: string[] = [];
  for (const suffix of SUFFIXES) {
    for (const variant of [`${base}${suffix}`, `${suffix}${base}`]) {
      if (legal(variant, candidate) && !out.includes(variant)) out.push(variant);
      if (out.length >= 3) return out;
    }
  }
  return out;
}
