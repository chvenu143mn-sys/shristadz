"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bookmark, Heart, TriangleAlert } from "lucide-react";
import type { VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { apiVideo, type RawVideo } from "@/features/feed/mappers";
import { SavedGridSkeleton } from "@/components/ui/Skeleton";
import "@/features/operate/operate.css";

export function SavedClient({
  initialVideos,
  initialNextCursor,
}: {
  initialVideos: VideoPost[] | null;
  initialNextCursor: string | null;
}) {
  const router = useRouter();
  // null means the server could not resolve the list — fall back to the
  // client-side fetch (and its 401 redirect / retry states) exactly as before.
  const [saved, setSaved] = useState<VideoPost[]>(() => initialVideos ?? []);
  const [loading, setLoading] = useState(initialVideos === null);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadPage = useCallback(
    async (cursor: string | null) => {
      const url = cursor ? `/api/saved?cursor=${encodeURIComponent(cursor)}` : "/api/saved";
      const r = await fetch(url, { cache: "no-store" });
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

  useEffect(() => {
    if (initialVideos !== null) return;
    let cancelled = false;
    setError(null);
    loadPage(null)
      .then((json) => {
        if (cancelled || !json) return;
        const items = (json?.videos ?? json?.items ?? []) as RawVideo[];
        setSaved(items.map(apiVideo));
        setNextCursor(typeof json?.nextCursor === "string" ? json.nextCursor : null);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error("[saved] failed to load:", err);
          setError("Something went wrong. Try again.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router, loadPage, initialVideos]);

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
      ) : error ? (
        <div className="op-empty">
          <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="op-empty-title">Something went wrong</p>
          <p className="op-empty-sub">{error}</p>
          <button type="button" onClick={() => window.location.reload()} className="op-btn-accent" style={{marginTop:16}}>
            Retry
          </button>
        </div>
      ) : saved.length === 0 ? (
        <div className="op-empty">
          <Bookmark size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="op-empty-title">No saved videos</p>
          <p className="op-empty-sub">Tap Save on any video — it will appear here.</p>
          <Link href="/discover" className="op-btn-accent" style={{ marginTop: 16 }}>
            Find videos to save
          </Link>
        </div>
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
