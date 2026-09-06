import { parse } from "tldts";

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

const MARKETPLACE_DOMAINS = new Set([
  "amazon.com",
  "amazon.in",
  "amazon.co.uk",
  "amazon.ca",
  "amazon.de",
  "amazon.fr",
  "amazon.it",
  "amazon.es",
  "amazon.nl",
  "amazon.com.au",
  "amazon.com.br",
  "amazon.com.mx",
  "amazon.com.tr",
  "amazon.sg",
  "amazon.ae",
  "amazon.pl",
  "amazon.se",
  "amazon.co.jp",
  "amzn.in",
  "amzn.to",
  "amzn.com",
  "amzn.eu",
  "amzn.co.uk",
  "amzn.de",
  "amzn.fr",
  "amzn.it",
  "amzn.es",
  "amzn.ca",
  "amzn.com.au",
  "amzn.co.jp",
  "a.co",
  "flipkart.com",
  "myntra.com",
  "ajio.com",
  "meesho.com",
  "nykaa.com",
  "nykaafashion.com",
  "tatascliq.in",
  "snapdeal.com",
  "shopclues.com",
  "1mg.com",
  "bigbasket.com",
  "ebay.com",
  "ebay.in",
  "etsy.com",
  "walmart.com",
  "target.com",
  "bestbuy.com",
  "aliexpress.com",
  "alibaba.com",
  "shopify.com",
  "myshopify.com",
]);

export function isKnownMarketplace(value: string): boolean {
  try {
    const { domain, hostname } = parse(value);
    if (!domain) return false;
    if (MARKETPLACE_DOMAINS.has(domain)) return true;
    // Suffix match on the parsed HOSTNAME only — never on the raw string, so
    // query/fragment smuggling like https://evil.com/?x=.myshopify.com fails.
    const host = (hostname ?? "").toLowerCase();
    return host === "myshopify.com" || host.endsWith(".myshopify.com");
  } catch {
    return false;
  }
}

/**
 * Product-link gate. Only secure (https) URLs on the approved marketplace
 * allowlist (or a *.myshopify.com store) pass. Blocks:
 * - `http://` (cleartext redirect surface)
 * - arbitrary third-party domains (phish/malware hosting)
 * - spoof domains like `amazon.in.evil.com` (tldts domain detection resists them)
 */
export function isAllowedProductUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    return isKnownMarketplace(url.origin);
  } catch {
    return false;
  }
}

/**
 * Registered destination domain for UI disclosure, e.g. "amazon.in".
 * Returns null for malformed input or non-https links.
 */
export function destinationDomain(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    return parse(url.hostname).domain ?? null;
  } catch {
    return null;
  }
}

const AFFILIATE_PARAM_PATTERNS = [
  /(^|&)(tag|affiliate_id|aff_id|aff|cjevent|ranEAID|ranSiteID|linkCode|linkId)=/i,
  /(^|&)(utm_affid|utm_affiliate|ref_rid|referral_code|aff_)=/i,
];

export type StoreInfo = {
  domain: string;
  name: string;
  ctaLabel: string;
  approved: boolean;
};

const STORE_PROFILES: Record<string, { name: string; cta: string }> = {
  "amzn.in": { name: "Amazon India", cta: "Open Amazon India" },
  "amzn.to": { name: "Amazon", cta: "Open Amazon" },
  "amazon.in": { name: "Amazon India", cta: "Open Amazon India" },
  "amazon.com": { name: "Amazon", cta: "Open Amazon" },
  "flipkart.com": { name: "Flipkart", cta: "Open Flipkart" },
  "nykaa.com": { name: "Nykaa", cta: "View on Nykaa" },
  "myntra.com": { name: "Myntra", cta: "View on Myntra" },
  "ajio.com": { name: "AJIO", cta: "View on AJIO" },
  "tatascliq.in": { name: "Tata CLiQ", cta: "View on Tata CLiQ" },
  "meesho.com": { name: "Meesho", cta: "Open Meesho" },
  "snapdeal.com": { name: "Snapdeal", cta: "Open Snapdeal" },
};

export function parseStore(value: string): StoreInfo | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    const { domain } = parse(url.hostname);
    if (!domain) return null;
    const profile = STORE_PROFILES[domain];
    const approved = MARKETPLACE_DOMAINS.has(domain);
    if (profile) {
      return { domain, name: profile.name, ctaLabel: profile.cta, approved };
    }
    const [first] = domain.split(".");
    const name = first.charAt(0).toUpperCase() + first.slice(1);
    return approved
      ? { domain, name, ctaLabel: "Open Store", approved }
      : {
          domain,
          name,
          ctaLabel: "Visit Brand Store",
          approved,
        };
  } catch {
    return null;
  }
}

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
  AFFILIATE: "Affiliate link — the creator may earn a commission",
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
