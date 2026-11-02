// The dependency-free half of this module lives in `product-url.shared.ts` so
// `"use client"` code can import it without pulling `tldts` (123.5 KB minified,
// PERF-022) into the client bundle. Re-exported here so every server call site
// - and the test suite - keeps one import path.
export {
  asCommerceDisclosure,
  checkedLabel,
  detectAffiliate,
  disclosureLabel,
  sanitizeProductUrl,
} from "./product-url.shared";
export type { CommerceDisclosure } from "./product-url.shared";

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
    const url = new URL(value);
    let host = url.hostname.toLowerCase();
    // Strip www. prefix for matching
    host = host.replace(/^www\./, "");
    if (MARKETPLACE_DOMAINS.has(host)) return true;
    // Suffix match on hostname only - never on raw string, so
    // query/fragment smuggling like https://evil.com/?x=.myshopify.com fails.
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
 * For known marketplace domains, returns the domain directly.
 * For unknown domains, extracts the registrable domain via smart split.
 */
export function destinationDomain(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    const hostname = url.hostname.toLowerCase();
    // Direct match for known domain
    if (MARKETPLACE_DOMAINS.has(hostname)) return hostname;
    if (hostname.endsWith(".myshopify.com")) {
      // For myshopify stores, return "myshopify.com" as the registrable domain
      return "myshopify.com";
    }
    // Strip common prefixes like www. for known multi-label domains
    const withoutWww = hostname.replace(/^www\./, "");
    if (MARKETPLACE_DOMAINS.has(withoutWww)) return withoutWww;
    if (withoutWww.endsWith(".myshopify.com")) {
      return "myshopify.com";
    }
    // For amazon-style ccTLD domains (amazon.in, flipkart.com, etc.)
    // Try stripping one label and checking if result is a known domain
    const parts = hostname.split(".");
    if (parts.length >= 3) {
      const maybeDomain = parts.slice(1).join(".");
      if (MARKETPLACE_DOMAINS.has(maybeDomain)) return maybeDomain;
    }
    // Generic: take last two labels as domain (registrable domain heuristic)
    if (parts.length >= 2) {
      return `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
    }
    return hostname;
  } catch {
    return null;
  }
}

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

/**
 * Extract domain from hostname for known marketplace patterns.
 * For known domains with multiple labels, returns as-is.
 * For unknown domains, returns first two labels.
 */
function extractDomain(hostname: string): string {
  const lower = hostname.toLowerCase();
  if (MARKETPLACE_DOMAINS.has(lower)) return lower;
  // For .myshopify.com suffix, return the base domain
  if (lower.endsWith(".myshopify.com")) {
    const withoutSuffix = lower.slice(0, -14); // remove ".myshopify.com"
    return withoutSuffix ? `${withoutSuffix}.myshopify.com` : "myshopify.com";
  }
  // Generic: take first two labels
  const parts = lower.split(".");
  return parts.length >= 2 ? `${parts[0]}.${parts[1]}` : lower;
}

export function parseStore(value: string): StoreInfo | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    let hostname = url.hostname.toLowerCase();
    // Strip www. prefix for known domain lookup
    hostname = hostname.replace(/^www\./, "");
    // For myshopify stores, domain is "myshopify.com" (registrable domain)
    // and name comes from the store subdomain
    if (hostname.endsWith(".myshopify.com")) {
      const domain = "myshopify.com";
      const approved = true; // myshopify.com is in MARKETPLACE_DOMAINS
      const storeName = hostname.slice(0, -14); // remove ".myshopify.com"
      const name = storeName.charAt(0).toUpperCase() + storeName.slice(1);
      return { domain, name, ctaLabel: "Open Store", approved };
    }
    // For other known domains
    const domain = MARKETPLACE_DOMAINS.has(hostname) ? hostname : extractDomain(hostname);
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
      : { domain, name, ctaLabel: "Visit Brand Store", approved };
  } catch {
    return null;
  }
}