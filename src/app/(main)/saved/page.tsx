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

  useEffect(() => {
    let cancelled = false;
    fetch("/api/saved")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return;
        setSaved((json?.videos ?? []).map(apiVideo));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
      ) : saved.length === 0 ? (
        <div className="op-empty">
          <div className="op-empty-icon">
            <Bookmark size={24} strokeWidth={1.75} />
          </div>
          <p className="op-empty-title">No saved videos</p>
          <p className="op-empty-sub">Videos you save will appear here.</p>
        </div>
      ) : (
        <div className="op-saved-grid">
          {saved.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => router.push(`/feed?v=${v.id}`)}
              className="op-saved-tile"
              aria-label={`${v.product.title}, ${formatCount(v.likes)} likes`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={v.posterUrl} alt="" />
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
