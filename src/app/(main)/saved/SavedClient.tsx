"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Heart } from "lucide-react";
import type { VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { apiVideo, type RawVideo } from "@/features/feed/mappers";
import { SavedGridSkeleton } from "@/lib/ui/Skeleton";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import "@/features/operate/operate.css";

export function SavedClient({
  initialVideos,
  initialNextCursor,
}: {
  initialVideos: VideoPost[] | null;
  initialNextCursor: string | null;
}) {
  const router = useRouter();
  // null means the server could not resolve the list  -  fall back to the
  // client-side fetch (and its 401 redirect / retry states) exactly as before.
  const [saved, setSaved] = useState<VideoPost[]>(() => initialVideos ?? []);
  const [loading, setLoading] = useState(initialVideos === null);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadPage = useCallback(
    async (cursor: string | null, signal?: AbortSignal) => {
      const url = cursor ? `/api/saved?cursor=${encodeURIComponent(cursor)}` : "/api/saved";
      const r = await fetch(url, { cache: "no-store", signal });
      if (r.status === 401) {
        const current = window.location.pathname + window.location.search;
        router.replace(`/login?redirect=${encodeURIComponent(current)}`);
        return null;
      }
      if (!r.ok) {
        const body = await r.json().catch(() => null);
        throw new Error(body?.error || `Request failed (${r.status})`);
      }
      return r.json();
    },
    [router]
  );

  const loadFirstPage = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const json = await loadPage(null, signal);
        if (signal?.aborted || !json) return;
        const items = (json?.videos ?? json?.items ?? []) as RawVideo[];
        setSaved(items.map(apiVideo));
        setNextCursor(typeof json?.nextCursor === "string" ? json.nextCursor : null);
      } catch (err) {
        if (signal?.aborted) return;
        console.error("[saved] failed to load:", err);
        setError("We couldn't reach the server. Check your connection and try again.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [loadPage]
  );

  useEffect(() => {
    if (initialVideos !== null) return;
    const controller = new AbortController();
    void loadFirstPage(controller.signal);
    return () => controller.abort();
  }, [initialVideos, loadFirstPage]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const json = await loadPage(nextCursor);
      if (!json) return;
      const items = (json?.videos ?? json?.items ?? []) as RawVideo[];
      setSaved((prev) => [...prev, ...items.map(apiVideo)]);
      setNextCursor(typeof json?.nextCursor === "string" ? json.nextCursor : null);
    } catch (err) {
      console.error("[saved] failed to load more:", err);
      setError("Couldn't load more. Try again.");
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="op-root">
      <header className="op-topbar">
        <div className="op-topbar-left">
          <h1 className="op-topbar-title">Saved</h1>
        </div>
        <div className="op-topbar-right">
          <span className="op-topbar-count">{saved.length}</span>
        </div>
      </header>

      {loading ? (
        <SavedGridSkeleton />
      ) : error && saved.length === 0 ? (
        <ErrorState
          compact
          title="Couldn't load saved videos"
          description={error}
          onRetry={() => void loadFirstPage()}
        />
      ) : saved.length === 0 ? (
        <EmptyState
          compact
          icon={Bookmark}
          title="No saved videos"
          description="Tap Save on any video  -  it will appear here."
          actionLabel="Find videos to save"
          onAction={() => router.push("/discover")}
        />
      ) : (
        <div className="op-saved-grid">
          {saved.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => router.push(`/video/${v.id}`)}
              className="op-saved-tile"
              aria-label={`${v.product.title}, ${formatCount(v.likes)} likes`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={v.posterUrl} alt="" loading="lazy" />
              <span className="op-saved-scrim">
                <Heart size={10} strokeWidth={2} fill="currentColor" className="op-saved-like" />
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatCount(v.likes)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {!loading && error && saved.length > 0 && (
        <p className="op-empty-sub" role="alert" style={{ textAlign: "center", padding: "12px 0" }}>
          {error}
        </p>
      )}
      {!loading && !error && nextCursor && (
        <div style={{ display: "flex", justifyContent: "center", padding: "16px 0 32px" }}>
          <button type="button" onClick={loadMore} disabled={loadingMore} className="op-btn-accent">
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      )}
    </div>
  );
}
