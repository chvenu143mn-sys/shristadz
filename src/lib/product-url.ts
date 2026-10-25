import { parse } from "tldts";

// The dependency-free half of this module lives in `product-url.shared.ts` so
// `"use client"` code can import it without pulling `tldts` into the client
// bundle (PERF-022). Re-exported here so every server call site  -  and the test
// suite  -  keeps one import path.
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
    const { domain, hostname } = parse(value);
    if (!domain) return false;
    if (MARKETPLACE_DOMAINS.has(domain)) return true;
    // Suffix match on the parsed HOSTNAME only  -  never on the raw string, so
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
