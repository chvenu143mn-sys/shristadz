"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, Search, Compass, Upload, Bell, User, Bookmark, GitCompare, Video } from "lucide-react";
import "./search.css";

export function SearchNext() {
  const params = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const router = useRouter();
  const [tab, setTab] = useState("all");
  const [videos, setVideos] = useState<any[]>([]);
  const [creators, setCreators] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!q) return;
    setLoading(true);
    fetch(`/api/search?q=${encodeURIComponent(q)}&type=all`)
      .then((r) => r.json())
      .then((j) => {
        setVideos(j.videos ?? []);
        setCreators(j.creators ?? []);
      })
      .finally(() => setLoading(false));
  }, [q]);

  const tabs = ["all", "videos", "creators", "brands", "products"];

  return (
    <div className="sr-root">
      <div className="sr-topbar">
        <button type="button" onClick={() => router.back()} className="sr-backbtn" aria-label="Back">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <div className="sr-topbar-title">Search</div>
      </div>

      <div className="sr-tabs" role="tablist" aria-label="Search filters">
        {tabs.map((t) => (
          <button key={t} className={tab === t ? "sr-tab active" : "sr-tab"} onClick={() => setTab(t)} role="tab" aria-selected={tab === t}>
            {t}
          </button>
        ))}
      </div>

      <div className="sr-query">
        {q ? (
          <>
            Results for <strong>“{q}”</strong>
          </>
        ) : (
          <span>Type to search</span>
        )}
      </div>

      {loading ? (
        <div className="sr-loading">
          <span>Loading…</span>
        </div>
      ) : videos.length === 0 && creators.length === 0 ? (
        <div className="sr-empty">
          <div style={{width:60,height:60,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Search size={27} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          <h3 className="sr-empty-title">No results</h3>
          <p className="sr-empty-sub">Nothing matches “{q}”.</p>
        </div>
      ) : (
        <>
          {(tab === "all" || tab === "videos") && videos.length > 0 && (
            <section className="sr-section">
              <h2 className="sr-h2">Videos</h2>
              <div className="sr-grid">
                {videos.slice(0, 6).map((v: any) => (
                  <button key={v.id} className="sr-card" onClick={() => router.push(`/feed?v=${v.id}`)}>
                    <img src={v.thumbnailUrl || v.posterUrl} alt="" />
                    <span className="sr-card-scrim" />
                    <span className="sr-card-meta">
                      <span className="sr-card-creator">
                        <span>{v.creator?.displayName ?? v.creator?.username ?? ""}</span>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {(tab === "all" || tab === "creators") && creators.length > 0 && (
            <section className="sr-section">
              <h2 className="sr-h2">Creators</h2>
              <div style={{ borderTop: "1px solid var(--sr-line)" }}>
                {creators.slice(0, 5).map((c: any) => (
                  <button key={c.id} type="button" className="sr-row" onClick={() => router.push(`/creator/${c.id}`)} style={{ width: "100%", border: 0, background: "transparent", cursor: "pointer", textAlign: "left" }}>
                    <img src={c.avatarUrl || c.image} alt="" className="sr-avatar" />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="sr-title" style={{ display: "block" }}>{c.displayName || c.username}</span>
                      <span className="sr-sub" style={{ display: "block" }}>@{c.username}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
