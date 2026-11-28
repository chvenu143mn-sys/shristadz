import type { Metadata } from "next";
import Link from "next/link";
import { Tag } from "lucide-react";
import { getFlowState } from "@/lib/flow/server";
import { getContent } from "@/lib/content";
import { siteUrl } from "@/lib/site";
import { LoadError } from "@/components/states/LoadError";
import {
  HashtagVideoGrid,
  normalizeHashtagVideos,
} from "@/features/hashtags/HashtagVideoGrid";
import "@/features/search/search.css";
import "@/features/hashtags/hashtags-explore.css";

export const dynamic = "force-dynamic";

async function fetchHashtagVideos(tag: string, cursor: string | null, sort: "top" | "recent") {
  const params = new URLSearchParams({ tag, limit: "20", sort });
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(`${siteUrl()}/api/hashtags/videos?${params}`, {
    cache: "no-store",
  });

  if (!res.ok) throw new Error(`videos_by_hashtag responded ${res.status}`);
  return (await res.json()) as { videos?: unknown; nextCursor?: unknown };
}

async function fetchHashtagDetail(tag: string) {
  const res = await fetch(`${siteUrl()}/api/hashtags/${encodeURIComponent(tag)}/detail`, {
    cache: "no-store",
  });

  if (!res.ok) throw new Error(`hashtag detail responded ${res.status}`);
  return (await res.json()) as HashtagDetail;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>;
}): Promise<Metadata> {
  const { tag } = await params;
  const safeTag = tag.replace(/^#/, "").toLowerCase();
  const href = `/h/${encodeURIComponent(safeTag)}`;
  return {
    title: `#${safeTag} · Videos`,
    description: `Discover product reviews, demos, and tutorials tagged #${safeTag} on Getnayi.`,
    alternates: { canonical: href },
    openGraph: {
      title: `#${safeTag} · Videos`,
      description: `Discover product reviews, demos, and tutorials tagged #${safeTag} on Getnayi.`,
      url: href,
      type: "website",
    },
  };
}

interface CreatorInfo {
  id: string;
  username: string;
  name: string | null;
  image: string | null;
  isVerified: boolean;
  displayName: string | null;
}

interface HashtagDetail {
  tag: string;
  videoCount: number;
  viewCount: number;
  topCreator: CreatorInfo | null;
  relatedHashtags: Array<{ tag: string; videoCount: number }>;
}

export default async function HashtagPage({
  params,
  searchParams,
}: {
  params: Promise<{ tag: string }>;
  searchParams: Promise<{ cursor?: string; sort?: "top" | "recent" }>;
}) {
  const { tag: rawTag } = await params;
  const { cursor: rawCursor, sort: rawSort } = await searchParams;
  const tag = rawTag.replace(/^#/, "").toLowerCase();
  const sort = rawSort === "recent" ? "recent" : "top";
  const cursor = typeof rawCursor === "string" && rawCursor ? rawCursor.slice(0, 120) : null;
  const tagHref = `/h/${encodeURIComponent(tag)}`;
  // Request-cached: the (main) layout's enforceFlow() already resolved this.
  const flow = await getFlowState();

  const [topTab, recentTab, emptyTitle, emptySub, createCta, errorTitle, errorSub] =
    await Promise.all([
      getContent("states.hashtag_tab_top", "Top Posts"),
      getContent("states.hashtag_tab_recent", "Recent Posts"),
      getContent("states.hashtag_empty_title", "No videos yet"),
      getContent("states.hashtag_empty_sub", "No videos have been tagged #{tag}. Be the first to post!"),
      getContent("states.hashtag_create_cta", "Create a video"),
      getContent("states.hashtag_error_title", "Something went wrong"),
      getContent("states.hashtag_error_sub", "Couldn't load videos for #{tag}. Please try again."),
    ]);

  let videos: ReturnType<typeof normalizeHashtagVideos> = [];
  let nextCursor: string | null = null;
  let detail: HashtagDetail | null = null;
  let error = false;

  try {
    const [videoData, detailData] = await Promise.all([
      fetchHashtagVideos(tag, cursor, sort),
      fetchHashtagDetail(tag).catch(() => null),
    ]);

    videos = normalizeHashtagVideos(videoData.videos);
    nextCursor = typeof videoData.nextCursor === "string" && videoData.nextCursor ? videoData.nextCursor : null;
    detail = detailData;
  } catch (err) {
    console.error("[hashtag] load failed:", err);
    error = true;
  }

  if (error) {
    return (
      <div className="sr-page hn-detail">
        <div className="sr-header">
          <Link href="/discover" className="sr-back">
            ← Back
          </Link>
          <h1 className="sr-tag-title">#{tag}</h1>
        </div>
        <div className="sr-empty">
          <LoadError
            title={errorTitle}
            description={errorSub.replace("{tag}", tag)}
            compact
          />
        </div>
      </div>
    );
  }

  const isEmpty = videos.length === 0 && !nextCursor;

  return (
    <div className="sr-page hn-detail">
      <div className="sr-header">
        <Link href="/discover" className="sr-back">
          ← Back
        </Link>
        <h1 className="sr-tag-title">#{tag}</h1>
        {detail && detail.videoCount !== undefined && (
          <span className="sr-tag-count">
            {detail.videoCount} video{detail.videoCount !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {detail && (detail.viewCount > 0 || detail.topCreator) && (
        <div className="hn-detail-row">
          {detail.viewCount > 0 && (
            <span className="hn-detail-sub">{detail.viewCount.toLocaleString()} views</span>
          )}
          {detail.topCreator && (
            <span className="hn-detail-sub">
              Top creator: {detail.topCreator.displayName || detail.topCreator.username}
            </span>
          )}
        </div>
      )}

      <div className="sr-tabs" style={{ padding: "0 16px" }}>
        <Link
          href={`${tagHref}?sort=top`}
          className={`sr-tab ${sort === "top" ? "active" : ""}`}
          aria-current={sort === "top" ? "page" : undefined}
        >
          {topTab}
        </Link>
        <Link
          href={`${tagHref}?sort=recent`}
          className={`sr-tab ${sort === "recent" ? "active" : ""}`}
          aria-current={sort === "recent" ? "page" : undefined}
        >
          {recentTab}
        </Link>
      </div>

      {isEmpty ? (
        <div className="sr-empty">
          <Tag size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <h3 className="sr-empty-title">{emptyTitle}</h3>
          <p className="sr-empty-sub">{emptySub.replace("{tag}", tag)}</p>
          {flow.canUpload ? (
            <Link href="/upload" className="sr-tab active" style={{ marginTop: 16, width: "fit-content" }}>
              {createCta}
            </Link>
          ) : null}
        </div>
      ) : (
        <HashtagVideoGrid
          key={`${tag}:${sort}`}
          tag={tag}
          sort={sort}
          initialVideos={videos}
          initialCursor={nextCursor}
        />
      )}

      {detail?.relatedHashtags && detail.relatedHashtags.length > 0 && (
        <div style={{ padding: "16px 16px 0" }}>
          <h2 className="sr-h2" style={{ margin: "0 0 8px 0" }}>
            Related hashtags
          </h2>
          <div className="hn-related-list">
            {detail.relatedHashtags.map((h) => (
              <Link
                key={h.tag}
                href={`/h/${encodeURIComponent(h.tag)}`}
                className="hn-related-chip"
              >
                #{h.tag}
                <span className="hn-related-count">{h.videoCount}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
