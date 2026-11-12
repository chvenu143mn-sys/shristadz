import "server-only";
import { createClient } from "@/lib/supabase/server";
import { cache } from "react";

export type CmsPageMeta = {
  title?: string;
  description?: string;
};

/**
 * Reads SEO overrides for a page slug from cms_pages (published shell only).
 * Returns an empty object when the page row is missing, inactive, or the read
 * fails — callers keep their static fallbacks.
 */
export const getCmsPageMeta = cache(async function getCmsPageMeta(slug: string): Promise<CmsPageMeta> {
  try {
    const supabase = await createClient();
    const { data, error } = await (supabase as any)
      .from("cms_pages")
      .select("seo_title, seo_description")
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();
    if (error || !data) return {};
    const out: CmsPageMeta = {};
    if (typeof data.seo_title === "string" && data.seo_title.length > 0) out.title = data.seo_title;
    if (typeof data.seo_description === "string" && data.seo_description.length > 0) out.description = data.seo_description;
    return out;
  } catch {
    return {};
  }
});
