"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Flame, RefreshCw, Search, X } from "lucide-react";
import "./discover.css";

export function DiscoverNext({ videos, newest, products, creators, brands, categories, loadError }: any) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const hero = videos?.[0];
  const rail = (videos || []).slice(1, 9);
  const shop = (products || []).slice(0, 6);
  const fresh = (newest || []).slice(0, 6);
  const onSearch = () => {
    if (q.trim()) router.push(`/search/results?q=${encodeURIComponent(q.trim())}`);
  };
  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/feed");
    }
  };

  return (
    <div className="dc-root" role="main">
      <h1 className="sr-only">Discover</h1>
      <div className="dc-topbar">
        <button type="button" onClick={goBack} className="dc-backbtn" aria-label="Back">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <div className="dc-search">
          <Search size={16} strokeWidth={1.75} style={{ color: "var(--dc-ink-3)", flex: "none" }} aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Products, creators, brands" onKeyDown={(e) => e.key === "Enter" && onSearch()} aria-label="Search" />
          {q.length > 0 ? (
            <button type="button" onClick={() => setQ("")} className="dc-iconbtn" aria-label="Clear search">
              <X size={18} strokeWidth={1.75} />
            </button>
          ) : (
            <button type="button" onClick={onSearch} className="dc-iconbtn" aria-label="Search">
              <Search size={18} strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {categories?.length > 0 && (
        <div className="dc-cats" role="list">
          {categories.slice(0, 6).map((c: any) => (
            <button key={c.id} className="dc-cat" onClick={() => router.push(`/category/${c.id}`)}>
              <span className="dc-cat-img" aria-hidden>
                {c.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.imageUrl} alt="" loading="lazy" />
                ) : (
                  <span className="dc-cat-fallback">{String(c.label ?? "?").charAt(0).toUpperCase()}</span>
                )}
              </span>
              <span className="dc-cat-label">{c.label}</span>
            </button>
          ))}
        </div>
      )}

      {hero && (
        <section className="dc-section">
          <div className="dc-shell">
            <h2 className="dc-h2">
              <Flame size={16} strokeWidth={2} style={{ color: "var(--dc-ink)" }} />
              Top this week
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
                  {p.imageUrl ? <img src={p.imageUrl} alt="" /> : null}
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
                {(v.posterUrl || v.thumbnailUrl) ? (
                  <img src={v.posterUrl || v.thumbnailUrl} alt="" />
                ) : null}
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
                {c.avatarUrl ? (
                  <img src={c.avatarUrl} alt="" style={{ width: "48px", height: "48px", borderRadius: "50%", objectFit: "cover" }} />
                ) : (
                  <span style={{ width: "48px", height: "48px", borderRadius: "50%", background: "var(--dc-surface-2)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 16, color: "var(--dc-ink-3)" }}>{(c.displayName || "?").charAt(0).toUpperCase()}</span>
                )}
                <span style={{ marginTop: "8px", fontSize: "12px", fontWeight: 700, color: "var(--dc-ink)" }}>{c.displayName}</span>
                <span style={{ fontSize: "11px", color: "var(--dc-ink-3)" }}>{c.followers} followers</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {loadError && (!videos || videos.length === 0) && (
        <div className="dc-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 16px" }}>
          <img src="/illustrations/assets/error/error-generic.svg" alt="" width="140" height="140" aria-hidden="true" />
          <p className="dc-empty-title">Something went wrong</p>
          <p className="dc-empty-sub">Discover couldn&apos;t load. Check your connection and try again.</p>
          <button type="button" onClick={() => router.refresh()} className="op-btn-accent" style={{ marginTop: 16 }}>
            <RefreshCw size={14} strokeWidth={2} />
            Retry
          </button>
        </div>
      )}

      {!loadError && (!videos || videos.length === 0) && (
        <div className="dc-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 16px" }}>
          <img src="/illustrations/assets/empty/empty-discover.svg" alt="" width="140" height="140" aria-hidden="true" />
          <p className="dc-empty-title">Discover is empty</p>
          <p className="dc-empty-sub">Upload a video to see it here.</p>
        </div>
      )}
    </div>
  );
}
