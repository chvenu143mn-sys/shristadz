export type BrandApplicationInput = {
  brandName: string;
  website: string;
  category: string;
  contactEmail: string;
  pitch: string;
};

export type ValidationResult =
  | { ok: true; value: BrandApplicationInput }
  | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const BRAND_APPLICATION_LIMITS = {
  brandName: [3, 80] as const,
  website: [3, 200] as const,
  pitch: [10, 240] as const,
};

/**
 * Creator-application display-name bounds.
 *
 * Shared by the billing client and POST /api/creator/application: the SP1
 * capability gate lives in one place, so the two copies cannot drift the way
 * two hand-written magic numbers did.
 */
export const CREATOR_APPLICATION_LIMITS = {
  displayName: [2, 50] as const,
} as const;

const CREATOR_DISPLAY_NAME_MIN_ERROR = "Display name must be at least 2 characters.";
const CREATOR_DISPLAY_NAME_MAX_ERROR = "Display name must be 50 characters or less.";

export type CreatorDisplayNameResult =
  | { ok: true; value: string }
  | { ok: false; error: string };

/** Trimmed display name, or the reason it is out of bounds. */
export function validateCreatorDisplayName(raw: unknown): CreatorDisplayNameResult {
  const value = text(raw);
  const [min, max] = CREATOR_APPLICATION_LIMITS.displayName;
  if (value.length < min) return { ok: false, error: CREATOR_DISPLAY_NAME_MIN_ERROR };
  if (value.length > max) return { ok: false, error: CREATOR_DISPLAY_NAME_MAX_ERROR };
  return { ok: true, value };
}

const BRAND_NAME_ERROR = "Brand name must be 3–80 characters.";
const WEBSITE_ERROR = "Enter a valid website (e.g. yourbrand.com).";
const CATEGORY_ERROR = "Choose a category.";
const EMAIL_ERROR = "Enter a valid contact email.";
const PITCH_ERROR = "Pitch must be 10–240 characters.";
const SUBMIT_FALLBACK = "We couldn't submit your application. Please try again.";
const DUPLICATE_BRAND_FALLBACK = "A brand with that name already exists. Please choose a different one.";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function inRange(value: string, [min, max]: readonly [number, number]): boolean {
  return value.length >= min && value.length <= max;
}

function isWellFormedWebsite(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    return parsed.hostname.includes(".");
  } catch {
    return false;
  }
}

export function normalizeWebsite(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export function validateBrandApplication(raw: unknown): ValidationResult {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, error: BRAND_NAME_ERROR };
  }
  const input = raw as Record<string, unknown>;

  const brandName = text(input.brandName);
  if (!inRange(brandName, BRAND_APPLICATION_LIMITS.brandName)) {
    return { ok: false, error: BRAND_NAME_ERROR };
  }

  const website = normalizeWebsite(text(input.website));
  if (!website || !inRange(website, BRAND_APPLICATION_LIMITS.website) || !isWellFormedWebsite(website)) {
    return { ok: false, error: WEBSITE_ERROR };
  }

  const category = text(input.category);
  if (!category) return { ok: false, error: CATEGORY_ERROR };

  const contactEmail = text(input.contactEmail);
  if (!contactEmail || contactEmail.length > 254 || !EMAIL_RE.test(contactEmail)) {
    return { ok: false, error: EMAIL_ERROR };
  }

  const pitch = text(input.pitch);
  if (!inRange(pitch, BRAND_APPLICATION_LIMITS.pitch)) {
    return { ok: false, error: PITCH_ERROR };
  }

  return {
    ok: true,
    value: { brandName, website, category, contactEmail, pitch },
  };
}

const FRIENDLY_PATTERNS = [
  /already in progress/i,
  /limit reached/i,
  /not eligible/i,
  /Unauthorized/i,
  /already exists/i,
  /Brand name must/i,
  /Enter a valid (website|contact email)/i,
  /Choose a category/i,
  /Pitch must/i,
];

export function mapSubmitError(message: string | null | undefined): string {
  if (message && FRIENDLY_PATTERNS.some((re) => re.test(message))) return message;
  return SUBMIT_FALLBACK;
}
