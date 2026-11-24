/** Settings toggle keys the preferences API accepts. Mirrored by the
 *  edge-mirror test against PREFERENCE_KEYS so a type can never name a
 *  toggle the Settings UI cannot represent (M12). */
export const ALLOWED_KEYS = [
  "likes",
  "comments",
  "followers",
  "mentions",
  "product_updates",
  "price_drops",
  "creator_updates",
  "brand_opportunities",
  "platform_updates",
  "security_alerts",
  "legal_updates_push",
] as const;
