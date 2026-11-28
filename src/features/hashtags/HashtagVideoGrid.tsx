"use client";

import { useState } from "react";
import Link from "next/link";

export type HashtagVideoItem = {
  id: string;
  thumbnailUrl: string;
  title: string;
  creatorName: string;
  creatorHandle: string;
};

const PAGE_SIZE = 20;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function normalizeHashtagVideo(row: unknown): HashtagVideoItem | null {
  const raw = asRecord(row);
  const id = asString(raw.id);
  if (!id) return null;

  const creator = asRecord(raw.creator);
  const handle = asString(creator.username);
  const display = asString(creator.displayName) || asString(creator.name) || handle;

  return {
    id,
    thumbnailUrl: asString(raw.thumbnailUrl),
    title: asString(raw.description) || asString(raw.title),
    creatorName: display,
    creatorHandle: handle,
  };
}

export function normalizeHashtagVideos(rows: unknown): HashtagVideoItem[] {
  if (!Array.isArray(rows)) return [];
  const out: HashtagVideoItem[] = [];
  for (const row of rows) {
    const item = normalizeHashtagVideo(row);
    if (item) out.push(item);
  }
  return out;
}

export function HashtagVideoGrid({
  tag,
  sort,
  initialVideos,
  initialCursor,
}: {
  tag: string;
  sort: "top" | "recent";
  initialVideos: HashtagVideoItem[];
  initialCursor: string | null;
}) {
  const [videos, setVideos] = useState<HashtagVideoItem[]>(initialVideos);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        tag,
        limit: String(PAGE_SIZE),
        sort,
        cursor,
      });
      const res = await fetch(`/api/hashtags/videos?${params}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: unknown } | null;
        setError(
          res.status === 429
            ? "Too many requests. Wait a moment and try again."
            : typeof payload?.error === "string"
              ? payload.error
              : "Couldn't load more videos."
        );
        return;
      }
      const data = (await res.json()) as { videos?: unknown; nextCursor?: unknown };
      const incoming = normalizeHashtagVideos(data.videos);
      setVideos((prev) => {
        const seen = new Set(prev.map((v) => v.id));
        return [...prev, ...incoming.filter((v) => !seen.has(v.id))];
      });
      setCursor(typeof data.nextCursor === "string" && data.nextCursor ? data.nextCursor : null);
    } catch {
      setError("Couldn't load more videos.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="sr-grid">
        {videos.map((v) => (
          <Link key={v.id} href={`/feed?v=${encodeURIComponent(v.id)}`} className="sr-card">
            {v.thumbnailUrl ? <img src={v.thumbnailUrl} alt={v.title} loading="lazy" /> : null}
            <span className="sr-card-scrim" />
            <span className="sr-card-meta">
              <span className="sr-card-creator">
                <span>{v.creatorName}</span>
                {v.creatorHandle ? <span>@{v.creatorHandle}</span> : null}
              </span>
            </span>
          </Link>
        ))}
      </div>

      <div className="hn-loadmore">
        {cursor ? (
          <button type="button" className="sr-tab active" onClick={loadMore} disabled={loading}>
            {loading ? "Loading…" : "Load more"}
          </button>
        ) : null}
        {error ? (
          <p className="hn-loadmore-error" role="status">
            {error}
          </p>
        ) : null}
      </div>
    </>
  );
}
