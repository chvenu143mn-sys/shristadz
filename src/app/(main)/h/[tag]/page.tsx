import type { Metadata } from "next";
import Link from "next/link";
import { Tag, TriangleAlert } from "lucide-react";
import { apiVideo } from "@/features/feed/mappers";
import { getFlowState } from "@/lib/flow/server";
import { getContent } from "@/lib/content";
import "@/features/search/search.css";
import "@/features/hashtags/hashtags-explore.css";

export const dynamic = "force-dynamic";

async function fetchHashtagVideos(tag: string, cursor?: string | null, sort: "top" | "recent" = "top") {
  const params = new URLSearchParams({
    tag,
    limit: "20",
    sort,
  });
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(`${process.env.NEXT_PUBLIC_SITE_URL || ""}/api/hashtags/videos?${params}`, {
    next: { tags: [`hashtag:${tag}`] },
  });

  if (!res.ok) {
    throw new Error("Failed to load hashtag videos");
  }

  return res.json();
}

async function fetchHashtagDetail(tag: string) {
  const res = await fetch(`${process.env.NEXT_PUBLIC_SITE_URL || ""}/api/hashtags/${encodeURIComponent(tag)}/detail`, {
    next: { tags: [`hashtag-detail:${tag}`] },
  });

  if (!res.ok) {
    throw new Error("Failed to load hashtag detail");
  }

  return res.json();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>;
}): Promise<Metadata> {
  const { tag } = await params;
  const safeTag = tag.replace(/^#/, "");
  return {
    title: `#${safeTag} · Videos`,
    description: `Discover product reviews, demos, and tutorials tagged #${safeTag} on Getnayi.`,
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
  const { cursor, sort: rawSort } = await searchParams;
  const tag = rawTag.replace(/^#/, "").toLowerCase();
  const sort = rawSort === "recent" ? "recent" : "top";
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

  let videos: any[] = [];
  let nextCursor: string | null = null;
  let error = false;
  let detail: HashtagDetail | null = null;

  try {
    const [videoData, detailData] = await Promise.all([
      fetchHashtagVideos(tag, cursor ?? null, sort).catch(() => ({ videos: [], nextCursor: null })),
      fetchHashtagDetail(tag).catch(() => null),
    ]);

    videos = videoData.videos ?? [];
    nextCursor = videoData.nextCursor ?? null;
    detail = detailData;
  } catch (err) {
    console.error("[hashtag] load failed:", err);
    error = true;
  }

  if (error && !videos.length) {
    return (
      <div className="sr-page">
        <div className="sr-header">
          <Link href="/discover" className="sr-back">
            ← Back
          </Link>
          <h1 className="sr-tag-title">#{tag}</h1>
        </div>
        <div className="sr-empty">
          <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <h3 className="sr-empty-title">{errorTitle}</h3>
          <p className="sr-empty-sub">{errorSub.replace("{tag}", tag)}</p>
        </div>
      </div>
    );
  }

  const mapped = videos.map(apiVideo);

  return (
    <div className="sr-page">
      <div className="sr-header">
        <Link href="/discover" className="sr-back">
          ← Back
        </Link>
        <h1 className="sr-tag-title">#{tag}</h1>
        {detail && detail.videoCount !== undefined && (
          <span className="sr-tag-count">{detail.videoCount} video{detail.videoCount !== 1 ? "s" : ""}</span>
        )}
      </div>

      {/* Stats + Top Creator */}
      {detail && (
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

      {/* Sort tabs */}
      <div className="sr-tabs" style={{ padding: "0 16px" }}>
        <Link
          href={`/h/${tag}?sort=top`}
          className={`sr-tab ${sort === "top" ? "active" : ""}`}
        >
          {topTab}
        </Link>
        <Link
          href={`/h/${tag}?sort=recent`}
          className={`sr-tab ${sort === "recent" ? "active" : ""}`}
        >
          {recentTab}
        </Link>
      </div>

      {mapped.length === 0 && !nextCursor && !error ? (
        <div className="sr-empty">
          <Tag size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <h3 className="sr-empty-title">{emptyTitle}</h3>
          <p className="sr-empty-sub">
            {emptySub.replace("{tag}", tag)}
          </p>
          {flow.canUpload ? (
            <Link href="/upload" className="sr-tab active" style={{ marginTop: 16, width: "fit-content" }}>
              {createCta}
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <div className="sr-grid">
            {mapped.map((v: any) => (
              <Link key={v.id} href={`/feed?v=${v.id}`} className="sr-card">
                <img src={v.thumbnailUrl} alt={v.title} loading="lazy" />
                <span className="sr-card-scrim" />
                <span className="sr-card-meta">
                  <span className="sr-card-creator">
                    <span>{v.creator.displayName || v.creator.username}</span>
                    <span>@{v.creator.username}</span>
                  </span>
                </span>
              </Link>
            ))}
          </div>

          {nextCursor && (
            <form method="get" action={`/h/${tag}`} style={{ marginTop: 24, textAlign: "center" }}>
              <input type="hidden" name="cursor" value={nextCursor} />
              <input type="hidden" name="sort" value={sort} />
              <button type="submit" className="sr-tab active">
                Load more
              </button>
            </form>
          )}
        </>
      )}

      {/* Related hashtags */}
      {detail?.relatedHashtags && detail.relatedHashtags.length > 0 && (
        <div style={{ padding: "16px 16px 0" }}>
          <h2 className="sr-h2" style={{ margin: "0 0 8px 0" }}>Related hashtags</h2>
          <div className="hn-related-list">
            {detail.relatedHashtags.map((h) => (
              <Link
                key={h.tag}
                href={`/h/${h.tag}`}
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
