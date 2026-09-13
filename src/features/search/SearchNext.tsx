"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, Search, X } from "lucide-react";
import "./search.css";

export function SearchNext() {
  const params = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const router = useRouter();
  const [tab, setTab] = useState("all");
  const [videos, setVideos] = useState<any[]>([]);
  const [creators, setCreators] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState(q);

  useEffect(() => {
    setDraft(q);
  }, [q]);

  useEffect(() => {
    if (!q) return;
    // Abort the previous request on every q change — otherwise a slow older
    // response can resolve last and clobber the UI with stale results while
    // the header already shows the new query.
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    fetch(`/api/search?q=${encodeURIComponent(q)}&type=all`, { signal: controller.signal })
      .then(async (r) => {
        // 429/5xx must render an error state, not a fake "No results":
        // j.videos etc. are undefined on error payloads and ?? [] would
        // silently turn an outage into an empty catalogue.
        if (!r.ok) throw new Error(`Search failed (${r.status})`);
        const j = await r.json();
        setVideos(j.videos ?? []);
        setCreators(j.creators ?? []);
        setBrands(j.brands ?? []);
        setProducts(j.products ?? []);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [q]);

  const retry = () => {
    setFailed(false);
    setLoading(true);
    fetch(`/api/search?q=${encodeURIComponent(q)}&type=all`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`Search failed (${r.status})`);
        const j = await r.json();
        setVideos(j.videos ?? []);
        setCreators(j.creators ?? []);
        setBrands(j.brands ?? []);
        setProducts(j.products ?? []);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  };

  const tabs = ["all", "videos", "creators", "brands", "products"];

  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/feed");
    }
  };

  const submitDraft = () => {
    const next = draft.trim();
    if (!next) return;
    if (next === q) return;
    router.push(`/search/results?q=${encodeURIComponent(next)}`);
  };

  const showVideos = tab === "all" || tab === "videos";
  const showCreators = tab === "all" || tab === "creators";
  const showBrands = tab === "all" || tab === "brands";
  const showProducts = tab === "all" || tab === "products";
  const hasAny = videos.length > 0 || creators.length > 0 || brands.length > 0 || products.length > 0;
  const tabEmpty =
    !loading &&
    hasAny &&
    ((tab === "videos" && videos.length === 0) ||
      (tab === "creators" && creators.length === 0) ||
      (tab === "brands" && brands.length === 0) ||
      (tab === "products" && products.length === 0));

  return (
    <div className="sr-root">
      <div className="sr-topbar">
        <button type="button" onClick={goBack} className="sr-backbtn" aria-label="Back">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <div className="sr-searchField">
          <span className="sr-searchIcon" aria-hidden>
            <Search size={16} strokeWidth={1.75} />
          </span>
          <input
            className="sr-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitDraft();
              }
            }}
            placeholder="Products, creators, brands"
            aria-label="Search"
          />
          {draft.length > 0 && (
            <button
              type="button"
              className="sr-inputClear"
              aria-label="Clear search"
              onClick={() => setDraft("")}
            >
              <X size={16} strokeWidth={2} />
            </button>
          )}
        </div>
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
        <div aria-busy="true" aria-label="Loading results">
          <div className="sr-grid" aria-hidden>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="sr-card sr-skel" />
            ))}
          </div>
          <div style={{ borderTop: "1px solid var(--sr-line)", marginTop: 16 }} aria-hidden>
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="sr-row">
                <div className="sr-avatar sr-skel" />
                <div style={{ flex: 1 }}>
                  <div className="sr-skel-line" style={{ width: "42%" }} />
                  <div className="sr-skel-line" style={{ width: "28%", marginTop: 6 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : failed ? (
        <div className="sr-empty">
          <h3 className="sr-empty-title">Something went wrong</h3>
          <p className="sr-empty-sub">Search hit a snag — please try again.</p>
          <button type="button" className="sr-tab active" onClick={retry} style={{ marginTop: 12 }}>
            Retry
          </button>
        </div>
      ) : !hasAny ? (
        <div className="sr-empty">
          <h3 className="sr-empty-title">No results</h3>
          <p className="sr-empty-sub">Nothing matches “{q}”.</p>
        </div>
      ) : tabEmpty ? (
        <div className="sr-empty">
          <h3 className="sr-empty-title">No {tab} for “{q}”</h3>
          <p className="sr-empty-sub">Try “all” to see everything we found.</p>
        </div>
      ) : (
        <>
          {showVideos && videos.length > 0 && (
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
          {showCreators && creators.length > 0 && (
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
          {showBrands && brands.length > 0 && (
            <section className="sr-section">
              <h2 className="sr-h2">Brands</h2>
              <div style={{ borderTop: "1px solid var(--sr-line)" }}>
                {brands.slice(0, 5).map((b: any) => (
                  <button key={b.id} type="button" className="sr-row" onClick={() => router.push(`/brand/${b.id}`)} style={{ width: "100%", border: 0, background: "transparent", cursor: "pointer", textAlign: "left" }}>
                    <img src={b.image || b.brandProfile?.logo} alt="" className="sr-avatar" />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="sr-title" style={{ display: "block" }}>{b.brandProfile?.brandName || b.displayName || b.username}</span>
                      <span className="sr-sub" style={{ display: "block" }}>@{b.username}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {showProducts && products.length > 0 && (
            <section className="sr-section">
              <h2 className="sr-h2">Products</h2>
              <div className="sr-product-grid">
                {products.slice(0, 6).map((p: any) => (
                  <button key={p.id} type="button" className="sr-product-card" onClick={() => router.push(`/product/${p.id}`)}>
                    <span className="sr-product-img">
                      {p.imageUrl ? <img src={p.imageUrl} alt="" /> : null}
                    </span>
                    <span className="sr-product-meta">
                      <span className="sr-product-title">{p.title}</span>
                      {p.price ? <span className="sr-product-price">₹{p.price}</span> : null}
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
