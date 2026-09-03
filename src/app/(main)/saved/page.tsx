"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, Bookmark } from "lucide-react";
import type { VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { apiVideo } from "@/features/feed/mappers";
import { SavedGridSkeleton } from "@/components/ui/Skeleton";
import "@/features/operate/operate.css";

export default function SavedPage() {
  const router = useRouter();
  const [saved, setSaved] = useState<VideoPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    fetch("/api/saved", { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 401) {
          if (!cancelled) {
            const current = window.location.pathname + window.location.search;
            router.replace(`/login?redirect=${encodeURIComponent(current)}`);
          }
          return null;
        }
        if (!r.ok) {
          const body = await r.json().catch(() => null);
          throw new Error(body?.error || `Request failed (${r.status})`);
        }
        return r.json();
      })
      .then((json) => {
        if (cancelled || !json) return;
        const items = (json?.videos ?? json?.items ?? []) as unknown[];
        setSaved(items.map(apiVideo));
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load saved videos");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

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
          <div style={{width:60,height:60,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Bookmark size={27} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          <p className="op-empty-title">Something went wrong</p>
          <p className="op-empty-sub">{error}</p>
          <button type="button" onClick={() => window.location.reload()} className="op-btn-accent" style={{marginTop:16}}>
            Retry
          </button>
        </div>
      ) : saved.length === 0 ? (
        <div className="op-empty">
          <div style={{width:60,height:60,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Bookmark size={27} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          <p className="op-empty-title">No saved videos</p>
          <p className="op-empty-sub">Tap Bookmark on any video — it will appear here.</p>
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
    </div>
  );
}
