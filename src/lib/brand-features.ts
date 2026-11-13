import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * AppSetting key controlling whether brand surfaces are available at all.
 * Default OFF: brand application, brand manage, public brand profiles and
 * brand deals analytics are all disabled until an admin flips it on.
 */
export const BRAND_FEATURES_KEY = "brand_features_enabled";

export async function getBrandFeaturesEnabled(supabase: SupabaseClient): Promise<boolean> {
  try {
    const { data } = await supabase
      .from("AppSetting")
      .select("value")
      .eq("key", BRAND_FEATURES_KEY)
      .maybeSingle();
    return typeof data?.value === "string" && data.value.trim().toLowerCase() === "true";
  } catch {
    return false;
  }
}
