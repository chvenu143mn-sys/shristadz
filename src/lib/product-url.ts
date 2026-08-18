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
    const { domain } = parse(value);
    if (!domain) return false;
    if (MARKETPLACE_DOMAINS.has(domain)) return true;
    return value.toLowerCase().includes(".myshopify.com");
  } catch {
    return false;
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
