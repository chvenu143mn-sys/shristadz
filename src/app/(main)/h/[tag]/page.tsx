import type { Metadata } from "next";
import Link from "next/link";
import { apiVideo } from "@/features/feed/mappers";
import "@/features/search/search.css";

export const dynamic = "force-dynamic";

async function fetchHashtagVideos(tag: string, cursor?: string | null) {
  const params = new URLSearchParams({
    tag,
    limit: "20",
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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>;
}): Promise<Metadata> {
  const { tag } = await params;
  const safeTag = tag.replace(/^#/, "");
  return {
    title: `#${safeTag} · Videos on Getnayi`,
    description: `Discover product reviews, demos, and tutorials tagged #${safeTag} on Getnayi.`,
  };
}

export default async function HashtagPage({
  params,
  searchParams,
}: {
  params: Promise<{ tag: string }>;
  searchParams: Promise<{ cursor?: string }>;
}) {
  const { tag: rawTag } = await params;
  const { cursor } = await searchParams;
  const tag = rawTag.replace(/^#/, "").toLowerCase();

  let videos: any[] = [];
  let nextCursor: string | null = null;
  let error = false;

  try {
    const data = await fetchHashtagVideos(tag, cursor ?? null);
    videos = data.videos ?? [];
    nextCursor = data.nextCursor ?? null;
  } catch (err) {
    console.error("[hashtag] load failed:", err);
    error = true;
  }

  if (error) {
    return (
      <div className="sr-page">
        <div className="sr-empty">
          <h3 className="sr-empty-title">Something went wrong</h3>
          <p className="sr-empty-sub">Couldn&apos;t load videos for #{tag}. Please try again.</p>
        </div>
      </div>
    );
  }

  if (videos.length === 0 && !nextCursor) {
    return (
      <div className="sr-page">
        <div className="sr-header">
          <Link href="/discover" className="sr-back">
            ← Back
          </Link>
          <h1 className="sr-tag-title">#{tag}</h1>
        </div>
        <div className="sr-empty">
          <h3 className="sr-empty-title">No videos yet</h3>
          <p className="sr-empty-sub">
            No videos have been tagged #{tag}. Be the first to post!
          </p>
          <Link href="/upload" className="sr-tab active" style={{ marginTop: 16, width: "fit-content" }}>
            Create a video
          </Link>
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
        <span className="sr-tag-count">{mapped.length} video{mapped.length !== 1 ? "s" : ""}</span>
      </div>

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
          <button type="submit" className="sr-tab active">
            Load more
          </button>
        </form>
      )}
    </div>
  );
}
