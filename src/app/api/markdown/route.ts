import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, noStoreHeaders, sharedCacheHeaders } from "@/lib/http";

export const dynamic = "force-dynamic";

const SITE = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ?? "https://getnayi.com";

// These branches render through get_video_detail / get_user_profile_by_username /
// get_feed_videos, all of which branch on auth.uid() (video_visibility_ok, the
// private-account gate, the Block filter)  -  so their body differs per viewer and a
// signed-in response must never enter the shared cache.
const VIEWER_SCOPED_PREFIXES = new Set(["video", "u", "category"]);

// Static copy is viewer-independent; keep it shared for every viewer.
const ANON_CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 3600 });
const VIEWER_CACHE = noStoreHeaders();

function esc(value: string | null | undefined): string {
  return (value ?? "").replace(/([\\`*_[\]<>])/g, "\\$1").replace(/\r?\n/g, " ").trim();
}

function mdResponse(body: string, status = 200, cache: HeadersInit = ANON_CACHE): NextResponse {
  return applyHeaders(
    new NextResponse(body, {
      status,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        Vary: "User-Agent",
      },
    }),
    cache
  );
}

function homeMarkdown(): string {
  return [
    "# Getnayi  -  short-form video product discovery",
    "",
    "Getnayi is a video-first social commerce platform for India. Creators and brands publish short product reviews, tutorials, and demos. Viewers discover products through real footage instead of staged photos, and shop the products featured in every video.",
    "",
    "Every linked product carries an honest disclosure label so you can shop confidently:",
    "",
    "- **Bought it myself**  -  the creator purchased the product with their own money.",
    "- **Affiliate link**  -  the creator earns a commission if you buy through the link.",
    "- **Paid partnership**  -  the creator was paid to feature the product.",
    "",
    "## Where to start",
    "",
    "- [Feed](/feed)  -  the full-screen video feed of reviews, tutorials, and demos",
    "- [Discover](/discover)  -  trending creators, categories, and products this week",
    "- [Trending](/trending)  -  the most-watched product videos right now",
    "- [Search](/search)  -  find videos, products, creators, and categories",
    "- [About](/about) · [Contact](/contact) · [Privacy policy](/privacy)",
    "",
    `Machine-readable index: ${SITE}/llms.txt`,
    "",
  ].join("\n");
}

function notFoundMarkdown(): string {
  return [
    "# 404  -  page not found",
    "",
    "This page doesn't exist on Getnayi or has been moved.",
    "",
    "Try one of these instead:",
    "",
    `- [Home](${SITE}/)  -  brand overview and section index`,
    `- [Feed](${SITE}/feed)  -  the main video feed`,
    `- [Discover](${SITE}/discover)  -  trending creators and categories`,
    `- [Search](${SITE}/search)  -  find videos, products, creators`,
    `- [sitemap.xml](${SITE}/sitemap.xml)  -  all public pages`,
    `- [llms.txt](${SITE}/llms.txt)  -  machine-readable site index`,
    "",
  ].join("\n");
}

function infoMarkdown(title: string, paragraphs: string[]): string {
  return [`# ${title}`, "", ...paragraphs, "", `[Back to Getnayi](${SITE}/feed)`, ""].join("\n\n");
}

type VideoDetail = {
  id: string;
  title: string | null;
  description: string | null;
  disclosure: string | null;
  category?: { name?: string | null; slug?: string | null } | null;
  creator?: { name?: string | null; username?: string | null } | null;
  products?: { title?: string | null; url?: string | null; price?: number | null; isAffiliate?: boolean }[] | null;
};

async function videoMarkdown(id: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_video_detail", { p_video_id: id });
  if (error || !data) return null;
  const row = data as unknown as VideoDetail;

  const lines: string[] = [
    `# ${esc(row.title) || "Untitled video"}`,
    "",
    row.creator?.username
      ? `By [${esc(row.creator.name) || esc(row.creator.username)}](${SITE}/u/${encodeURIComponent(row.creator.username)})`
      : "By a Getnayi creator",
    "",
  ];
  if (row.category?.name) lines.push(`Category: ${esc(row.category.name)}.`, "");
  if (row.disclosure) lines.push(`Disclosure: ${esc(row.disclosure)}.`, "");
  if (row.description) lines.push(esc(row.description), "");
  lines.push(`Watch: ${SITE}/video/${row.id}`, "");

  if (row.products && row.products.length > 0) {
    lines.push("## Products in this video", "");
    for (const p of row.products) {
      if (!p.url) continue;
      const bits = [esc(p.title) || "Product"];
      if (typeof p.price === "number") bits.push(`Rs ${p.price.toLocaleString("en-IN")}`);
      if (p.isAffiliate) bits.push("affiliate link");
      lines.push(`- [${bits.join("  -  ")}](${p.url})`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

type ProfileDetail = {
  id: string;
  name: string | null;
  username: string;
  bio: string | null;
};

async function profileMarkdown(username: string): Promise<string | null> {
  const supabase = await createClient();
  const { data: profileData, error } = await supabase.rpc("get_user_profile_by_username", {
    p_username: username,
  });
  if (error || !profileData) return null;
  const user = profileData as unknown as ProfileDetail;

  const lines: string[] = [
    `# ${esc(user.name) || esc(user.username)} on Getnayi`,
    "",
  ];
  if (user.bio) lines.push(esc(user.bio), "");
  lines.push(`Profile: ${SITE}/u/${encodeURIComponent(user.username)}`, "");

  const { data: feedData } = await supabase.rpc("get_feed_videos", {
    p_creator_id: user.id,
    p_limit: 20,
  });
  const feed = feedData as unknown as { videos?: { id: string; title: string | null }[] } | null;
  const videos = feed?.videos ?? [];
  if (videos.length > 0) {
    lines.push("## Videos", "");
    for (const v of videos) {
      lines.push(`- [${esc(v.title) || "Untitled video"}](${SITE}/video/${v.id})`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

type CategoryDetail = { id: string; name: string; slug: string };

async function categoryMarkdown(id: string): Promise<string | null> {
  const supabase = await createClient();
  const { data: category, error } = await supabase
    .from("Category")
    .select("id, name, slug")
    .eq("id", id)
    .maybeSingle();
  if (error || !category) return null;
  const cat = category as unknown as CategoryDetail;

  const lines: string[] = [`# ${esc(cat.name)} videos on Getnayi`, ""];
  const { data: feedData } = await supabase.rpc("get_feed_videos", {
    p_category_slug: cat.slug,
    p_limit: 20,
  });
  const feed = feedData as unknown as { videos?: { id: string; title: string | null }[] } | null;
  const videos = feed?.videos ?? [];
  if (videos.length > 0) {
    for (const v of videos) {
      lines.push(`- [${esc(v.title) || "Untitled video"}](${SITE}/video/${v.id})`);
    }
  } else {
    lines.push("No published videos in this category yet.");
  }
  lines.push("");
  return lines.join("\n");
}

export async function GET(request: NextRequest) {
  // Fail closed: anything that throws before the policy is resolved is never cached.
  let cache: HeadersInit = VIEWER_CACHE;
  try {
    const raw = request.headers.get("x-markdown-path") ?? request.nextUrl.searchParams.get("path") ?? "/";
    const path = raw.split("?")[0].replace(/\/+$/, "") || "/";
    const parts = path.split("/").filter(Boolean);

    const viewerScoped = VIEWER_SCOPED_PREFIXES.has(parts[0] ?? "");
    cache = viewerScoped ? VIEWER_CACHE : ANON_CACHE;
    if (viewerScoped) {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) cache = ANON_CACHE;
    }

    if (parts.length === 0) return mdResponse(homeMarkdown());
    switch (parts[0]) {
      case "about":
        return mdResponse(
          infoMarkdown("About Getnayi", [
            "Getnayi is a video-first social commerce platform for India. Creators and brands publish short product reviews, tutorials, and demos; viewers discover products through real footage instead of staged photos.",
            "Every product shown in a video carries an honest disclosure label  -  whether it was self-purchased, an affiliate link, or a paid partnership.",
          ])
        );
      case "contact":
        return mdResponse(
          infoMarkdown("Contact Getnayi", [
            "Support and general questions: support@getnayi.com",
            "Business and partnerships: business@getnayi.com",
            "Report content directly from any video's share menu.",
          ])
        );
      case "privacy":
        return mdResponse(
          infoMarkdown("Privacy policy", [
            "We collect only what the app needs to work: your account details (email, display name), the content you upload, and basic usage analytics such as page views and video playback events.",
            "We never sell your personal data. Payment details never touch our servers  -  Phase 1 links out to external stores.",
            "You can delete your account and uploaded content at any time from Settings, or email privacy@getnayi.com for data export or erasure requests.",
          ])
        );
      case "discover":
      case "trending":
    return mdResponse(homeMarkdown());
      case "feed":
        return mdResponse(
          infoMarkdown("Getnayi feed", [
            "The Getnayi feed is a full-screen, swipe-to-scroll short-video player. Each video is a product review, tutorial, or demo published by a creator or a brand. Every product linked inside a video carries an honest disclosure label - bought-it-myself, affiliate link, or paid partnership - so viewers know exactly what they are watching before they shop.",
            "Because the feed is an interactive video player it renders best in a browser:",
            `${SITE}/feed`,
            "",
            "Individual videos are readable as markdown at their /video/{id} URLs, including each video's creator, category, disclosure, and linked products.",
            "Trending picks this week: [Discover](/discover) and [Trending](/trending).",
          ])
        );
      case "search":
        return mdResponse(
          infoMarkdown("Search Getnayi", [
            `Search videos, products, creators, and categories: ${SITE}/search`,
          ])
        );
      case "video":
        if (parts[1]) {
          const body = await videoMarkdown(parts[1]);
          if (body) return mdResponse(body, 200, cache);
        }
        break;
      case "u":
        if (parts[1]) {
          const body = await profileMarkdown(decodeURIComponent(parts[1]));
          if (body) return mdResponse(body, 200, cache);
        }
        break;
      case "category":
        if (parts[1]) {
          const body = await categoryMarkdown(parts[1]);
          if (body) return mdResponse(body, 200, cache);
        }
        break;
    }
    return mdResponse(notFoundMarkdown(), 404, cache);
  } catch (error) {
    console.error("Markdown render error:", error);
    return mdResponse("# Getnayi\n\nContent temporarily unavailable.\n", 500, cache);
  }
}
