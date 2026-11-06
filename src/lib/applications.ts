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
  tagline: [0, 80] as const,
  bio: [0, 300] as const,
  instagramHandle: [0, 60] as const,
  youtubeHandle: [0, 60] as const,
  websiteUrl: [0, 200] as const,
  contentSampleUrl: [0, 200] as const,
  productExperience: [0, 500] as const,
  motivation: [0, 500] as const,
  equipment: [0, 300] as const,
} as const;

/**
 * Controlled values for structured creator-application fields. Shared by the
 * billing client (form options), POST /api/creator/application (server-side
 * validation) and the SQL RPC (defence in depth). The three lists must stay in
 * sync with supabase/migrations/202611060001_creator_application_fields.sql.
 */
export const CREATOR_AUDIENCE_SIZES = [
  "0-10k",
  "10k-50k",
  "50k-100k",
  "100k-500k",
  "500k+",
] as const;

export const CREATOR_CONTENT_FORMATS = [
  "short_video",
  "long_video",
  "photo_carousel",
  "text_post",
  "live_stream",
  "other",
] as const;

export const CREATOR_PUBLISH_FREQUENCIES = [
  "daily",
  "weekly",
  "biweekly",
  "monthly",
  "occasional",
] as const;

export const CREATOR_LANGUAGES = [
  "english",
  "hindi",
  "tamil",
  "telugu",
  "kannada",
  "malayalam",
  "marathi",
  "gujarati",
  "bengali",
  "punjabi",
  "other",
] as const;

const CREATOR_AUDIENCE_ERROR = "Choose a valid audience size.";
const CREATOR_FORMATS_ERROR = "Choose at least one valid content format.";
const CREATOR_LANGUAGE_ERROR = "Choose at least one valid content language.";
const CREATOR_FREQUENCY_ERROR = "Choose a valid publishing frequency.";
const CREATOR_FIELD_TOO_LONG = (label: string, max: number) =>
  `${label} must be ${max} characters or less.`;

export type CreatorApplicationPatch = {
  displayName: string;
  tagline?: string | null;
  bio?: string | null;
  categoryId?: string | null;
  instagramHandle?: string | null;
  youtubeHandle?: string | null;
  websiteUrl?: string | null;
  contentSampleUrl?: string | null;
  contentSampleType?: string | null;
  portfolioUrls?: string[] | null;
  audienceSize?: string | null;
  contentLanguages?: string[] | null;
  contentFormats?: string[] | null;
  publishFrequency?: string | null;
  productExperience?: string | null;
  motivation?: string | null;
  equipment?: string | null;
};

export type CreatorFieldsResult = { ok: true; value: CreatorApplicationPatch } | { ok: false; error: string };

function textOrNull(raw: unknown): string | null {
  const v = text(raw);
  return v || null;
}

function stringList(raw: unknown, maxItems: number): { ok: true; value: string[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, value: [] };
  if (!Array.isArray(raw)) return { ok: false, error: "Expected a list." };
  if (raw.length > maxItems) return { ok: false, error: `Keep it to ${maxItems} items or fewer.` };
  const values: string[] = [];
  for (const item of raw) {
    const v = text(item);
    if (!v || v.length > 60) return { ok: false, error: "Each entry must be 60 characters or less." };
    values.push(v);
  }
  return { ok: true, value: values };
}

/** Like stringList, but an explicit null stays null (clear) instead of []. */
function listOrNull(raw: unknown, maxItems: number): { ok: true; value: string[] | null } | { ok: false; error: string } {
  if (raw === null) return { ok: true, value: null };
  const list = stringList(raw, maxItems);
  if (!list.ok) return list;
  return { ok: true, value: list.value };
}

function inAllowlist<T extends string>(value: string | null, list: readonly T[]): value is T {
  return value !== null && (list as readonly string[]).includes(value);
}

/**
 * Validate the creator-application field set and return a PRESENCE-AWARE
 * patch. Only keys present in the input appear in the result, which is the
 * resubmission contract: omitted = preserve, explicit null/blank = clear,
 * supplied = update.
 */
export function validateCreatorApplicationFields(raw: unknown): CreatorFieldsResult {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, error: "Invalid application payload." };
  }
  const input = raw as Record<string, unknown>;
  const has = (k: string): boolean => k in input;

  const displayNameCheck = validateCreatorDisplayName(input.displayName);
  if (!displayNameCheck.ok) return displayNameCheck;

  const out: CreatorApplicationPatch = { displayName: displayNameCheck.value };

  if (has("tagline")) out.tagline = textOrNull(input.tagline);
  if (has("bio")) out.bio = textOrNull(input.bio);
  if (has("categoryId")) out.categoryId = textOrNull(input.categoryId);
  if (has("instagramHandle")) out.instagramHandle = textOrNull(input.instagramHandle);
  if (has("youtubeHandle")) out.youtubeHandle = textOrNull(input.youtubeHandle);
  if (has("websiteUrl")) out.websiteUrl = textOrNull(input.websiteUrl);
  if (has("contentSampleUrl")) out.contentSampleUrl = textOrNull(input.contentSampleUrl);
  if (has("contentSampleType")) out.contentSampleType = textOrNull(input.contentSampleType);

  for (const [label, value, hi] of [
    ["Tagline", out.tagline, CREATOR_APPLICATION_LIMITS.tagline[1]],
    ["Bio", out.bio, CREATOR_APPLICATION_LIMITS.bio[1]],
    ["Instagram handle", out.instagramHandle, CREATOR_APPLICATION_LIMITS.instagramHandle[1]],
    ["YouTube handle", out.youtubeHandle, CREATOR_APPLICATION_LIMITS.youtubeHandle[1]],
    ["Website URL", out.websiteUrl, CREATOR_APPLICATION_LIMITS.websiteUrl[1]],
    ["Content sample URL", out.contentSampleUrl, CREATOR_APPLICATION_LIMITS.contentSampleUrl[1]],
  ] as const) {
    if (value !== null && value !== undefined && value.length > hi) {
      return { ok: false, error: CREATOR_FIELD_TOO_LONG(label, hi) };
    }
  }

  if (has("audienceSize")) {
    const audienceSize = textOrNull(input.audienceSize);
    if (audienceSize !== null && !inAllowlist(audienceSize, CREATOR_AUDIENCE_SIZES)) {
      return { ok: false, error: CREATOR_AUDIENCE_ERROR };
    }
    out.audienceSize = audienceSize;
  }

  if (has("contentFormats")) {
    const formats = listOrNull(input.contentFormats, 6);
    if (!formats.ok) return formats;
    if (formats.value !== null && formats.value.some((f) => !inAllowlist(f, CREATOR_CONTENT_FORMATS))) {
      return { ok: false, error: CREATOR_FORMATS_ERROR };
    }
    out.contentFormats = formats.value;
  }

  if (has("contentLanguages")) {
    const languages = listOrNull(input.contentLanguages, 6);
    if (!languages.ok) return languages;
    if (languages.value !== null && languages.value.some((l) => !inAllowlist(l, CREATOR_LANGUAGES))) {
      return { ok: false, error: CREATOR_LANGUAGE_ERROR };
    }
    out.contentLanguages = languages.value;
  }

  if (has("publishFrequency")) {
    const publishFrequency = textOrNull(input.publishFrequency);
    if (publishFrequency !== null && !inAllowlist(publishFrequency, CREATOR_PUBLISH_FREQUENCIES)) {
      return { ok: false, error: CREATOR_FREQUENCY_ERROR };
    }
    out.publishFrequency = publishFrequency;
  }

  if (has("productExperience")) {
    const productExperience = textOrNull(input.productExperience);
    if (productExperience !== null && productExperience.length > CREATOR_APPLICATION_LIMITS.productExperience[1]) {
      return { ok: false, error: CREATOR_FIELD_TOO_LONG("Product experience", CREATOR_APPLICATION_LIMITS.productExperience[1]) };
    }
    out.productExperience = productExperience;
  }

  if (has("motivation")) {
    const motivation = textOrNull(input.motivation);
    if (motivation !== null && motivation.length > CREATOR_APPLICATION_LIMITS.motivation[1]) {
      return { ok: false, error: CREATOR_FIELD_TOO_LONG("Motivation", CREATOR_APPLICATION_LIMITS.motivation[1]) };
    }
    out.motivation = motivation;
  }

  if (has("equipment")) {
    const equipment = textOrNull(input.equipment);
    if (equipment !== null && equipment.length > CREATOR_APPLICATION_LIMITS.equipment[1]) {
      return { ok: false, error: CREATOR_FIELD_TOO_LONG("Equipment", CREATOR_APPLICATION_LIMITS.equipment[1]) };
    }
    out.equipment = equipment;
  }

  if (has("portfolioUrls")) {
    const portfolio = listOrNull(input.portfolioUrls, 10);
    if (!portfolio.ok) return portfolio;
    if (portfolio.value !== null && portfolio.value.some((u) => u.length > 200)) {
      return { ok: false, error: "Portfolio URLs must be 200 characters or less." };
    }
    out.portfolioUrls = portfolio.value;
  }

  return { ok: true, value: out };
}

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
