export const reportReasons = [
  { id: "fake-product", label: "Fake product" },
  { id: "broken-link", label: "Broken link" },
  { id: "misleading-claim", label: "Misleading claim" },
  { id: "undisclosed-promotion", label: "Undisclosed promotion" },
  { id: "scam", label: "Scam or fraud" },
  { id: "harassment", label: "Harassment" },
  { id: "copyright", label: "Copyright violation" },
  { id: "other", label: "Other" },
];

export const trendingSearches = [
  "linen shirt", "minimal backpack", "phone stand", "edc knife", "desk lamp", "sneakers",
];

export const SKIN_TYPES = [
  { id: "OILY", label: "Oily" },
  { id: "DRY", label: "Dry" },
  { id: "COMBINATION", label: "Combination" },
  { id: "NORMAL", label: "Normal" },
  { id: "SENSITIVE", label: "Sensitive" },
] as const;

export const BEAUTY_CONCERNS = [
  { id: "ACNE", label: "Acne & breakouts" },
  { id: "PIGMENTATION", label: "Dark spots" },
  { id: "DRYNESS", label: "Dryness" },
  { id: "OILINESS", label: "Oiliness" },
  { id: "SENSITIVITY", label: "Sensitivity" },
  { id: "ANTI_AGING", label: "Fine lines" },
  { id: "DULLNESS", label: "Dullness" },
  { id: "HAIR_FALL", label: "Hair fall" },
  { id: "FRIZZ", label: "Frizz" },
  { id: "DANDRUFF", label: "Dandruff" },
] as const;

export const SKIN_CONCERNS = BEAUTY_CONCERNS.filter((c) =>
  ["ACNE", "PIGMENTATION", "DRYNESS", "OILINESS", "SENSITIVITY", "ANTI_AGING", "DULLNESS"].includes(c.id)
);

export const HAIR_CONCERNS = BEAUTY_CONCERNS.filter((c) =>
  ["HAIR_FALL", "FRIZZ", "DANDRUFF"].includes(c.id)
);

export const PRICE_BANDS = [
  { id: "UNDER_300", label: "Under ₹300" },
  { id: "UNDER_500", label: "Under ₹500" },
  { id: "UNDER_1000", label: "Under ₹1000" },
  { id: "UNDER_2000", label: "Under ₹2000" },
  { id: "ABOVE_2000", label: "₹2000+" },
] as const;

export const VIDEO_CONTENT_TYPES = [
  { id: "REVIEW", label: "Review" },
  { id: "DUPE", label: "Dupe / Alternative" },
  { id: "HAUL", label: "Haul" },
  { id: "GRWM", label: "GRWM" },
  { id: "TUTORIAL", label: "Tutorial" },
  { id: "DEMO", label: "Demo" },
] as const;

export type BeautyProfile = {
  skinType: string | null;
  concerns: string[];
  priceBand: string | null;
};

export const BEAUTY_PROFILE_KEY = "getnayi:beauty-profile";

export const defaultBeautyProfile: BeautyProfile = {
  skinType: null,
  concerns: [],
  priceBand: null,
};
