export type Disclosure = "SELF_PURCHASED" | "AFFILIATE" | "PAID_PARTNERSHIP";
export type PublishPhase = "idle" | "uploading" | "processing" | "submitting" | "done";
export type ProductData = {
  title: string;
  url: string;
  mrp: string;
  price: string;
  imageUrl?: string;
  realImageUrl?: string;
  couponCode?: string;
  couponLabel?: string;
  description?: string;
  storeName?: string;
  goodFor?: string;
  skipIf?: string;
  variant?: string;
  quantity?: string;
};
export type LinkCheckResult = {
  ok: boolean;
  url?: string;
  store?: { name: string; domain: string; approved: boolean } | null;
  checkedAt?: string;
  message?: string;
};
