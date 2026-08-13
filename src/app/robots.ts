import type { MetadataRoute } from "next";

const SITE_URL = "https://www.getnayi.com";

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
