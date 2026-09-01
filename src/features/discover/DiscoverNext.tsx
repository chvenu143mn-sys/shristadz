"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Flame, Search, Compass, Upload, Bell, User, Bookmark, GitCompare, Video } from "lucide-react";
import "./discover.css";

export function DiscoverNext({ videos, newest, products, creators, brands, categories }: any) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const hero = videos?.[0];
  const rail = (videos || []).slice(1, 9);
  const shop = (products || []).slice(0, 6);
  const fresh = (newest || []).slice(0, 6);
  const onSearch = () => {
    if (q.trim()) router.push(`/search/results?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <div className="dc-root">
      <div className="dc-topbar">
        <button type="button" onClick={() => router.back()} className="dc-backbtn" aria-label="Back">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <div className="dc-search">
          <Search size={16} strokeWidth={1.75} style={{ color: "var(--dc-ink-3)", flex: "none" }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Products, creators, brands" onKeyDown={(e) => e.key === "Enter" && onSearch()} aria-label="Search" />
          <button type="button" onClick={onSearch} className="dc-iconbtn" aria-label="Search">
            <Search size={18} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {categories?.length > 0 && (
        <div className="dc-chips" role="list">
          {categories.slice(0, 8).map((c: any) => (
            <button key={c.id} className="dc-chip" onClick={() => router.push(`/category/${c.id}`)}>
              {c.label}
            </button>
          ))}
        </div>
      )}

      <div className="dc-tabs" role="tablist" aria-label="Discover sections">
        <button className="dc-tab active" aria-selected>Top 10</button>
        <button className="dc-tab">Shop the look</button>
        <button className="dc-tab">Creators</button>
        <button className="dc-tab">Fresh drop</button>
      </div>

      {hero && (
        <section className="dc-section">
          <div className="dc-shell">
            <h2 className="dc-h2">
              <Flame size={16} strokeWidth={2} style={{ color: "var(--dc-ink)" }} />
              Top 10 this week
            </h2>
          </div>
          <div className="dc-grid-hero">
            <button type="button" className="dc-hero" onClick={() => router.push(`/feed?v=${hero.id}`)}>
              <img src={hero.posterUrl || hero.thumbnailUrl} alt="" />
              <span className="dc-rank">#1</span>
              <span className="dc-scrim" />
              <span className="dc-meta">
                <span className="dc-creator">{hero.creator?.displayName || hero.creator?.username}</span>
              </span>
            </button>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {(videos || []).slice(1, 3).map((v: any, i: number) => (
                <button key={v.id} type="button" className="dc-hero" style={{ flex: 1 }} onClick={() => router.push(`/feed?v=${v.id}`)}>
                  <img src={v.posterUrl || v.thumbnailUrl} alt="" />
                  <span className="dc-rank">#{i + 2}</span>
                  <span className="dc-scrim" />
                </button>
              ))}
            </div>
          </div>
          <div className="dc-rail">
            {rail.map((v: any, i: number) => (
              <button key={v.id} type="button" className="dc-rail-card" onClick={() => router.push(`/feed?v=${v.id}`)}>
                <img src={v.posterUrl || v.thumbnailUrl} alt="" />
                <span className="dc-rank">#{i + 2}</span>
                <span className="dc-scrim" />
              </button>
            ))}
          </div>
        </section>
      )}

      {shop.length > 0 && (
        <section className="dc-section">
          <div className="dc-shell">
            <h2 className="dc-h2">Shop the look</h2>
          </div>
          <div className="dc-shop">
            {shop.map((p: any) => (
              <button key={p.id} type="button" className="dc-shop-card" onClick={() => router.push(`/product/${p.id}`)}>
                <span className="dc-shop-img">
                  <img src={p.imageUrl} alt="" />
                </span>
                <span className="dc-shop-meta">
                  <span className="dc-shop-title">{p.title}</span>
                  <span className="dc-shop-price">₹{p.price}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {fresh.length > 0 && (
        <section className="dc-section">
          <div className="dc-shell">
            <h2 className="dc-h2">Fresh drop</h2>
          </div>
          <div className="dc-rail">
            {fresh.map((v: any) => (
              <button key={v.id} type="button" className="dc-rail-card" onClick={() => router.push(`/feed?v=${v.id}`)}>
                <img src={v.posterUrl || v.thumbnailUrl} alt="" />
                <span className="dc-scrim" />
              </button>
            ))}
          </div>
        </section>
      )}

      {creators?.length > 0 && (
        <section className="dc-section">
          <div className="dc-shell">
            <h2 className="dc-h2">Creators to follow</h2>
          </div>
          <div className="dc-rail">
            {creators.slice(0, 8).map((c: any) => (
              <button key={c.id} type="button" className="dc-rail-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "12px" }} onClick={() => router.push(`/creator/${c.id}`)}>
                <img src={c.avatarUrl} alt="" style={{ width: "48px", height: "48px", borderRadius: "50%", objectFit: "cover" }} />
                <span style={{ marginTop: "8px", fontSize: "12px", fontWeight: 700, color: "var(--dc-ink)" }}>{c.displayName}</span>
                <span style={{ fontSize: "11px", color: "var(--dc-ink-3)" }}>{c.followers} followers</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {(!videos || videos.length === 0) && (
        <div className="dc-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 16px" }}>
          <div style={{width:60,height:60,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Search size={27} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          <p className="dc-empty-title">Discover is empty</p>
          <p className="dc-empty-sub">Upload a video to see it here.</p>
        </div>
      )}
    </div>
  );
}
