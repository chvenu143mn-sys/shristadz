/**
 * The part of `product-url.ts` that needs no public-suffix list, so it can be
 * imported from `"use client"` modules without dragging `tldts` (123.5 KB
 * minified, PERF-022) into the client bundle.
 *
 * The split is exactly the set of helpers that never touch the parsed
 * registrable domain. `isKnownMarketplace`, `isAllowedProductUrl`,
 * `destinationDomain` and `parseStore` all need `parse()`, and the allowlist
 * carries ccTLD entries (`amazon.co.uk`, `amazon.com.au`, `amazon.co.jp`) that a
 * hand-rolled label split cannot reproduce safely  -  so those stay server-side
 * in `product-url.ts`. Re-exported from there, so there is still one definition
 * per function.
 */

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "utm_cid",
  "utm_reader",
  "utm_pubreferrer",
  "utm_swu",
  "utm_affid",
  "utm_affiliate",
  "fbclid",
  "gclid",
  "dclid",
  "igshid",
  "igsh",
  "twclid",
  "msclkid",
  "ttclid",
  "li_fat_id",
  "mc_cid",
  "mc_eid",
  "mkt_tok",
  "srsltid",
  "sca_esv",
  "spm",
  "ref",
  "ref_rid",
  "referral_code",
  "affiliate_id",
  "aff_id",
  "aff",
  "cjevent",
  "hsa_cam",
  "hsa_grp",
  "hsa_mt",
  "hsa_src",
  "hsa_ad",
  "hsa_acc",
  "hsa_net",
  "hsa_kw",
  "hsa_tgt",
  "hsa_ver",
  "_hsenc",
  "_hsmi",
  "wickedid",
  "yclid",
  "gbraid",
  "wbraid",
  "zanpid",
  "ranMID",
  "ranEAID",
  "ranSiteID",
  "linkCode",
  "linkId",
]);

export function sanitizeProductUrl(value: string): string {
  try {
    const url = new URL(value);
    for (const key of TRACKING_PARAMS) url.searchParams.delete(key);
    return url.toString();
  } catch {
    return "";
  }
}

const AFFILIATE_PARAM_PATTERNS = [
  /(^|&)(tag|affiliate_id|aff_id|aff|cjevent|ranEAID|ranSiteID|linkCode|linkId)=/i,
  /(^|&)(utm_affid|utm_affiliate|ref_rid|referral_code|aff_)=/i,
];

export function detectAffiliate(value: string): boolean {
  try {
    const url = new URL(value);
    const q = url.search.slice(1) + "&";
    return AFFILIATE_PARAM_PATTERNS.some((re) => re.test(q)) || /\/dp\/[A-Z0-9]{5,}/i.test(url.pathname) && url.hostname.includes("amazon") && /(^|&)tag=/i.test(q);
  } catch {
    return false;
  }
}

export type CommerceDisclosure = "SELF_PURCHASED" | "AFFILIATE" | "PAID_PARTNERSHIP";

const DISCLOSURE_VALUES: readonly string[] = ["SELF_PURCHASED", "AFFILIATE", "PAID_PARTNERSHIP"];

export function asCommerceDisclosure(value: unknown): CommerceDisclosure | null {
  return typeof value === "string" && DISCLOSURE_VALUES.includes(value)
    ? (value as CommerceDisclosure)
    : null;
}

const DISCLOSURE_LABELS: Record<CommerceDisclosure, string> = {
  SELF_PURCHASED: "Creator bought this themselves",
  AFFILIATE: "Affiliate link  -  the creator may earn a commission",
  PAID_PARTNERSHIP: "Paid partnership with the brand",
};

export function disclosureLabel(disclosure: CommerceDisclosure): string {
  return DISCLOSURE_LABELS[disclosure];
}

export function checkedLabel(urlCheckedAt: string | null | undefined): string | null {
  if (!urlCheckedAt) return null;
  const checked = new Date(urlCheckedAt);
  if (Number.isNaN(checked.getTime())) return null;
  const now = new Date();
  const sameDay =
    checked.getFullYear() === now.getFullYear() &&
    checked.getMonth() === now.getMonth() &&
    checked.getDate() === now.getDate();
  const sameYear = checked.getFullYear() === now.getFullYear();
  return sameDay
    ? "Link checked today"
    : sameYear
      ? `Link checked ${checked.getDate()} ${checked.toLocaleDateString("en-US", { month: "short" })}`
      : `Link checked ${checked.getDate()} ${checked.toLocaleDateString("en-US", { month: "short", year: "numeric" })}`;
}