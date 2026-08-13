import type { MetadataRoute } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://getnayi.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/upload", "/settings", "/saved", "/profile/edit"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
