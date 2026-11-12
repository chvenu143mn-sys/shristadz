/**
 * Readable grouping of application payload fields for the admin review sheet.
 *
 * The sheet previously rendered raw `Object.entries(payload)` — every key as
 * an unlabeled row. This groups known creator fields into sections with
 * human labels, keeps the generic fallback for unknown fields (so new columns
 * never disappear), and formats structured values (arrays, allowlist keys)
 * into readable strings.
 *
 * Note: the allowlists below are DISPLAY labels only. The authoritative
 * controlled values live in the SQL RPC and src/lib/applications.ts.
 */

export type ApplicationFieldGroup = {
  label: string;
  fields: { key: string; label: string; value: string }[];
};

const CREATOR_FIELD_LABELS: Record<string, string> = {
  displayName: "Display name",
  tagline: "Tagline",
  bio: "Bio",
  categoryId: "Category",
  instagramHandle: "Instagram handle",
  youtubeHandle: "YouTube handle",
  websiteUrl: "Website",
  contentSampleUrl: "Content sample URL",
  contentSampleType: "Sample type",
  portfolioUrls: "Portfolio URLs",
  audienceSize: "Audience size",
  contentLanguages: "Content languages",
  contentFormats: "Content formats",
  publishFrequency: "Publishing frequency",
  productExperience: "Product experience",
  motivation: "Motivation",
  equipment: "Equipment",
};

const BRAND_FIELD_LABELS: Record<string, string> = {
  brandName: "Brand name",
  website: "Website",
  category: "Category",
  contactEmail: "Contact email",
  pitch: "Pitch",
};

const FORMAT_LABELS: Record<string, string> = {
  short_video: "Short video",
  long_video: "Long video",
  photo_carousel: "Photo carousel",
  text_post: "Text post",
  live_stream: "Live stream",
  other: "Other",
};

const FREQUENCY_LABELS: Record<string, string> = {
  daily: "Daily",
  weekly: "Weekly",
  biweekly: "Bi-weekly",
  monthly: "Monthly",
  occasional: "Occasional",
};

const LANGUAGE_LABELS: Record<string, string> = {
  english: "English",
  hindi: "Hindi",
  tamil: "Tamil",
  telugu: "Telugu",
  kannada: "Kannada",
  malayalam: "Malayalam",
  marathi: "Marathi",
  gujarati: "Gujarati",
  bengali: "Bengali",
  punjabi: "Punjabi",
  other: "Other",
};

function formatValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  if (Array.isArray(value)) {
    if (key === "contentFormats") {
      return value.map((v) => FORMAT_LABELS[String(v)] ?? String(v)).join(", ");
    }
    if (key === "contentLanguages") {
      return value.map((v) => LANGUAGE_LABELS[String(v)] ?? String(v)).join(", ");
    }
    if (key === "portfolioUrls") {
      return value.join(", ");
    }
    return value.join(", ");
  }
  if (key === "publishFrequency") {
    return FREQUENCY_LABELS[String(value)] ?? String(value);
  }
  return String(value);
}

/**
 * Group a payload into readable sections. Unknown keys land in the "Other"
 * group, so forward-compatible additions remain visible.
 */
export function groupApplicationPayload(
  payload: Record<string, unknown>,
  kind: "brand" | "creator"
): ApplicationFieldGroup[] {
  const labels = kind === "brand" ? BRAND_FIELD_LABELS : CREATOR_FIELD_LABELS;
  const other: ApplicationFieldGroup = { label: "Other", fields: [] };

  const known: ApplicationFieldGroup = { label: kind === "brand" ? "Brand" : "Creator", fields: [] };

  for (const [key, value] of Object.entries(payload)) {
    const formatted = formatValue(key, value);
    const field = { key, label: labels[key] ?? key, value: formatted };
    if (labels[key]) {
      known.fields.push(field);
    } else {
      other.fields.push(field);
    }
  }

  if (kind === "brand") {
    const groups: ApplicationFieldGroup[] = [];
    if (known.fields.length > 0) groups.push(known);
    if (other.fields.length > 0) groups.push(other);
    return groups;
  }

  // Creator: split the known fields into readable sections.
  const sections: Record<string, ApplicationFieldGroup> = {
    Profile: { label: "Profile", fields: [] },
    "Content & reach": { label: "Content & reach", fields: [] },
    "Motivation & background": { label: "Motivation & background", fields: [] },
  };
  for (const f of known.fields) {
    if (["displayName", "tagline", "bio", "categoryId"].includes(f.key)) {
      sections.Profile.fields.push(f);
    } else if (
      [
        "audienceSize",
        "contentLanguages",
        "contentFormats",
        "publishFrequency",
        "instagramHandle",
        "youtubeHandle",
        "websiteUrl",
        "contentSampleUrl",
        "contentSampleType",
        "portfolioUrls",
      ].includes(f.key)
    ) {
      sections["Content & reach"].fields.push(f);
    } else {
      sections["Motivation & background"].fields.push(f);
    }
  }
  const groups: ApplicationFieldGroup[] = [];
  for (const name of ["Profile", "Content & reach", "Motivation & background"]) {
    if (sections[name].fields.length > 0) groups.push(sections[name]);
  }
  if (other.fields.length > 0) groups.push(other);
  return groups;
}
