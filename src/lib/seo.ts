import type { Metadata } from "next";
import { siteUrl } from "@/lib/site";

const OG_IMAGE = "/social/og-image.png";

export type PublicSeo = {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
};

/**
 * Metadata for a page crawlers should index. Sets a self-canonical and carries
 * the Open Graph/Twitter image forward explicitly: `openGraph` is replaced
 * wholesale by a child segment, so omitting `images` here would silently drop
 * the root layout's card on every page that uses this helper.
 */
export function publicMetadata({ title, description, path, keywords }: PublicSeo): Metadata {
  const url = `${siteUrl()}${path}`;
  return {
    title,
    description,
    keywords,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      type: "website",
      siteName: "Getnayi",
      locale: "en_IN",
      url,
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [OG_IMAGE],
    },
  };
}

/**
 * Metadata for an authenticated or per-account surface. These render nothing a
 * crawler can rank, and a logged-out crawl is a redirect, so they are excluded
 * rather than given a description. `robots.txt` disallows most of them already;
 * the meta tag is what actually removes a URL that was indexed earlier.
 */
export function noindexMetadata(title: string): Metadata {
  return { title, robots: { index: false, follow: false } };
}
