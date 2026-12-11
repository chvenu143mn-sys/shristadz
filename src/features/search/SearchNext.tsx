"use client";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ChevronLeft, ChevronRight, Clock, Search, SearchX, TrendingUp, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import "./search.css";
import { trendingSearches } from "@/lib/constants";
import { highlightMatch } from "@/lib/hashtags";
import { apiErrorMessage } from "@/lib/api-error";
import { openStoreLink } from "@/lib/open-store";
import { isAllowedProductUrl, destinationDomain } from "@/lib/product-url";
import { cn } from "@/utils/cn";
import { VerifiedBadge } from "@/lib/ui/Badge";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { optimizedImageUrl, responsiveSrcSet } from "@/lib/image";
import { colors } from "@/design-system";

const SEARCH_LIMIT = 16;
const DEBOUNCE_MS = 300;
// Queries shorter than this are not worth a round trip; typing "a" or "b"
// is almost always noise and just burns a cold function + DB scan.
const MIN_QUERY_LENGTH = 2;
const RECENT_STORAGE_KEY = "getnayi:search-history";
const MAX_RECENT = 8;

const SEARCH_TABS = [
  { id: "all", label: "All" },
  { id: "videos", label: "Videos" },
  { id: "products", label: "Products" },
  { id: "hashtags", label: "Hashtags" },
  { id: "creators", label: "Creators" },
  { id: "brands", label: "Brands" },
] as const;

type TabId = (typeof SEARCH_TABS)[number]["id"];

interface VideoResult {
  id: string;
  title: string;
  thumbnailUrl: string | null;
  duration: number | null;
  viewCount: number;
  creator?: { username: string; name: string | null; image: string | null; isVerified: boolean } | null;
}

interface ProductResult {
  id: string;
  title: string;
  url: string;
  price: string | null;
  imageUrl: string | null;
}

interface HashtagResult {
  tag: string;
  videoCount: number;
  viewCount: number;
}

interface CreatorResult {
  id: string;
  username: string;
  name: string | null;
  image: string | null;
  isVerified: boolean;
  role: string;
}

interface SearchResponse {
  videos: VideoResult[];
  products: ProductResult[];
  hashtags: HashtagResult[];
  creators: CreatorResult[];
  brands: CreatorResult[];
  categories: unknown[];
  nextPage: number | null;
  hasNext: boolean;
}

// Single-flight: concurrent identical queries share one network request
const inFlight = new Map<string, Promise<SearchResponse | { error: string }>>();

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const handler = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debounced;
}

function useRecentSearches(): {
  queries: string[];
  add: (q: string) => void;
  remove: (q: string) => void;
  clear: () => void;
} {
  const [queries, setQueries] = useState<string[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      if (raw) setQueries(JSON.parse(raw));
    } catch {
      // Unreadable or corrupt history starts the recents list empty.
    }
  }, []);

  const persist = useCallback((next: string[]) => {
    const capped = next.slice(0, MAX_RECENT);
    setQueries(capped);
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(capped));
    } catch {
      // Recents are convenience only; a quota error must not fail the search itself.
    }
  }, []);

  // A state updater must stay pure: React may re-invoke it (StrictMode,
  // concurrent rebase), and calling setState for the same component from inside
  // another setState updater is unsupported. The old `add`/`remove`/`clear`
  // each did both the localStorage write and a nested setQueries from *inside*
  // the updater, which dropped or duplicated entries intermittently. Compute
  // `next` in the handler and hand it to persist() once.
  const add = useCallback(
    (q: string) => {
      const trimmed = q.trim();
      if (!trimmed) return;
      persist([trimmed, ...queries.filter((x) => x !== trimmed)]);
    },
    [persist, queries]
  );

  const remove = useCallback(
    (q: string) => {
      persist(queries.filter((x) => x !== q));
    },
    [persist, queries]
  );

  const clear = useCallback(() => persist([]), [persist]);

  return { queries, add, remove, clear };
}

function fetchSearch(query: string, tab: TabId, page: number, signal?: AbortSignal): Promise<SearchResponse | { error: string }> {
  const cacheKey = `${query}:${tab}:${page}`;
  const existing = inFlight.get(cacheKey);
  if (existing) return existing;

  const params = new URLSearchParams({
    q: query,
    type: tab,
    limit: String(SEARCH_LIMIT),
    page: String(page),
  });
  const promise = fetch(`/api/search?${params}`, {
    signal: AbortSignal.any([AbortSignal.timeout(10_000), ...(signal ? [signal] : [])]),
  })
    .then(async (r) => {
      if (!r.ok) {
        const data = await r.json().catch(() => null);
        // /api/search answers with a plain-string `error` on 500 and an
        // `{code, message}` object on 429; reading only `.message` silently
        // dropped the server diagnostic and always fell back to the status.
        throw new Error(apiErrorMessage(data?.error, `Search failed (${r.status})`));
      }
      return (r.json() as Promise<SearchResponse>) ?? { error: "Unexpected response" };
    })
    .catch((err) => {
      if (err?.name === "AbortError") throw err;
      return { error: err instanceof Error ? err.message : String(err) };
    });

  inFlight.set(cacheKey, promise);
  promise.finally(() => inFlight.delete(cacheKey));
  return promise;
}

/* ─── Presentational sub-components ─── */

function SearchBar({
  value,
  onChange,
  onClear,
  autoFocus = false,
}: {
  value: string;
  onChange: (v: string) => void;
  onClear: () => void;
  autoFocus?: boolean;
}) {
  return (
    <div className="sr-searchField">
      <Search size={18} strokeWidth={1.75} className="sr-searchIcon" aria-hidden />
      <input
        type="search"
        id="sh-search-q"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search products, creators, hashtags"
        className="sr-input"
        autoFocus={autoFocus}
        aria-label="Search"
        spellCheck={false}
      />
      {value ? (
        <button
          type="button"
          onClick={onClear}
          className="sr-inputClear"
          aria-label="Clear search"
          tabIndex={-1}
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      ) : null}
    </div>
  );
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query.trim() || !text) return <>{text || ""}</>;
  const parts = highlightMatch(text, query);
  return (
    <>
      {parts.map((part, i) =>
        part.match ? (
          <mark key={i} className="sr-highlight">
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        )
      )}
    </>
  );
}

function VideoCard({ v, query }: { v: VideoResult; query: string }) {
  const creator = v.creator;
  const duration =
    v.duration != null
      ? `${Math.floor(v.duration / 60)}:${String(Math.floor(v.duration % 60)).padStart(2, "0")}`
      : null;
  return (
    <Link href={`/feed?v=${v.id}`} className="sr-card">
      {v.thumbnailUrl ? (
        <OptimizedImage
          src={optimizedImageUrl(v.thumbnailUrl, { width: 480 })}
          srcSet={responsiveSrcSet(v.thumbnailUrl, { widths: [240, 480] }) || undefined}
          alt={v.title}
          width={480}
          sizes="(max-width: 768px) 50vw, 240px"
        />
      ) : (
        <div className="sr-card-scrim" style={{ background: colors.surface }} />
      )}
      {duration && <span className="sr-card-duration">{duration}</span>}
      <div className="sr-card-meta">
        <div className="sr-card-creator">
          {creator?.image ? (
            <OptimizedImage src={optimizedImageUrl(creator.image, { width: 36, height: 36, fit: "cover" })} alt={creator.username} width={18} height={18} />
          ) : null}
          <span>{creator?.username || "unknown"}</span>
        </div>
      </div>
    </Link>
  );
}

function ProductCard({ p, query }: { p: ProductResult; query: string }) {
  const store = p.url ? destinationDomain(p.url) : null;
  const canOpen = Boolean(p.url && isAllowedProductUrl(p.url) && store);
  const open = () => {
    if (canOpen && p.url) openStoreLink(p.url);
  };

  return (
    <div
      className={`sr-product-card${canOpen ? "" : " sr-product-card--static"}`}
      onClick={open}
      role={canOpen ? "button" : undefined}
      tabIndex={canOpen ? 0 : undefined}
      onKeyDown={
        canOpen
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                open();
              }
            }
          : undefined
      }
      aria-label={canOpen ? `Open ${p.title} on ${store}` : undefined}
    >
      <div className="sr-product-img">
        {p.imageUrl ? (
          <OptimizedImage
            src={optimizedImageUrl(p.imageUrl, { width: 480 })}
            srcSet={responsiveSrcSet(p.imageUrl, { widths: [240, 480] }) || undefined}
            alt={p.title}
            width={480}
            sizes="(max-width: 768px) 50vw, 240px"
          />
        ) : null}
      </div>
      <div className="sr-product-meta">
        <h3 className="sr-product-title">
          <HighlightedText text={p.title} query={query} />
        </h3>
        {store && <span className="sr-product-brand">{store}</span>}
        {p.price && <span className="sr-product-price">{p.price}</span>}
      </div>
    </div>
  );
}

function HashtagRow({ h, query, onClick }: { h: HashtagResult; query: string; onClick: () => void }) {
  return (
    <button type="button" className="sr-row" onClick={onClick}>
      <div className="sr-hashtag-dot">
        <span className="sr-hashtag-hash" aria-hidden>
          #
        </span>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="sr-title">
          <HighlightedText text={h.tag} query={query} />
        </div>
        <div className="sr-sub">{h.videoCount} video{h.videoCount !== 1 ? "s" : ""}</div>
      </div>
      <ChevronRight size={18} className="sr-chevron" />
    </button>
  );
}

function CreatorRow({ u, query, href }: { u: CreatorResult; query: string; href: string }) {
  const displayName = u.name || u.username;
  return (
    <Link href={href} className="sr-row">
      <div className="sr-avatar-placeholder">
        {u.image ? (
          <OptimizedImage src={optimizedImageUrl(u.image, { width: 88, height: 88, fit: "cover" })} alt={displayName} width={44} height={44} className="sr-avatar-img" />
        ) : (
          <span className="sr-avatar-initial">{u.username?.[0]?.toUpperCase() || "?"}</span>
        )}
        {u.isVerified && (
          <span className="sr-verified-check">
            <VerifiedBadge size={14} />
          </span>
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="sr-title">
          <HighlightedText text={displayName} query={query} />
        </div>
        <div className="sr-sub">@{u.username}</div>
      </div>
      <ChevronRight size={18} className="sr-chevron" />
    </Link>
  );
}

function SectionHeader({ title, count }: { title: string; count?: number }) {
  return (
    <div className="sr-section" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <h2 className="sr-h2" style={{ margin: 0 }}>{title}</h2>
      {count !== undefined && count > 0 && (
        <span className="sr-h2" style={{ color: "var(--sr-ink-3)", fontWeight: 500 }}>{count} result{count !== 1 ? "s" : ""}</span>
      )}
    </div>
  );
}

function SkeletonRow({ count = 5 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="sr-row">
          <div className="sr-skel sr-skel-avatar" />
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            <div className="sr-skel-line" style={{ height: 14, width: "60%", borderRadius: "var(--radius-rsm)" }} />
            <div className="sr-skel-line" style={{ height: 12, width: "40%", borderRadius: "var(--radius-rsm)" }} />
          </div>
        </div>
      ))}
    </>
  );
}

function VideoSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="sr-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="sr-card">
          <div className="sr-skel" style={{ aspectRatio: "3/4", width: "100%" }} />
        </div>
      ))}
    </div>
  );
}

export function SearchNext() {
  const params = useSearchParams();
  const initialQuery = params.get("q") ?? "";
  const initialTabRaw = params.get("tab") ?? "all";
  const initialTab = SEARCH_TABS.some((t) => t.id === initialTabRaw) ? (initialTabRaw as TabId) : "all";
  const router = useRouter();
  const goBack = useBack("/discover");

  const [query, setQuery] = useState(initialQuery);
  const [tab, setTab] = useState<TabId>(initialTab);
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<Record<TabId, unknown[]>>({
    all: [],
    videos: [],
    products: [],
    hashtags: [],
    creators: [],
    brands: [],
  });
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const inFlightRef = useRef(false);

  const debouncedQuery = useDebounce(query, DEBOUNCE_MS);
  const { queries: recent, add: addRecent, remove: removeRecent, clear: clearRecent } = useRecentSearches();
  const hasQuery = debouncedQuery.trim().length > 0 && query.trim().length > 0;

  // Sync URL with tab + query (push to history only when user interacts)
  const updateUrl = useCallback(
    (newQuery: string, newTab: TabId) => {
      const newParams = new URLSearchParams();
      const trimmed = newQuery.trim();
      if (trimmed) newParams.set("q", trimmed);
      newParams.set("tab", newTab);
      router.replace(`/search/results?${newParams.toString()}`, { scroll: false });
    },
    [router]
  );

  // Reset pagination when query or tab changes
  useEffect(() => {
    setPage(1);
    setResults({
      all: [],
      videos: [],
      products: [],
      hashtags: [],
      creators: [],
      brands: [],
    });
    setHasNext(false);
  }, [debouncedQuery, tab]);

  // Fetch results
  useEffect(() => {
    // Sequence + abort guard: when the query/tab/page changes mid-flight, the
    // previous response must never win. Without this, a slow earlier search
    // could overwrite the results of a newer one (visible as "results for the
    // wrong query" while typing).
    let cancelled = false;
    const controller = new AbortController();

    const doFetch = async () => {
      const trimmed = debouncedQuery.trim();
      if (trimmed.length < MIN_QUERY_LENGTH) {
        setResults({ all: [], videos: [], products: [], hashtags: [], creators: [], brands: [] });
        setLoading(false);
        setError(null);
        inFlightRef.current = false;
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await fetchSearch(trimmed, tab, page, controller.signal);
        if (cancelled) return;
        if ("error" in res) {
          setError(res.error || "Search failed");
        } else {
          const videos = (res.videos ?? []) as VideoResult[];
          const products = (res.products ?? []) as ProductResult[];
          const hashtags = (res.hashtags ?? []) as HashtagResult[];
          const creators = (res.creators ?? []) as CreatorResult[];
          const brands = (res.brands ?? []) as CreatorResult[];

          if (page === 1) {
            setResults({
              all: videos,
              videos,
              products,
              hashtags,
              creators,
              brands,
            });
          } else {
            setResults((prev) => ({
              all: [...(prev.all as VideoResult[]), ...videos],
              videos: [...(prev.videos as VideoResult[]), ...videos],
              products: [...(prev.products as ProductResult[]), ...products],
              hashtags: [...(prev.hashtags as HashtagResult[]), ...hashtags],
              creators: [...(prev.creators as CreatorResult[]), ...creators],
              brands: [...(prev.brands as CreatorResult[]), ...brands],
            }));
          }
          setHasNext(res.hasNext ?? false);
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) {
          setLoading(false);
          inFlightRef.current = false;
        }
      }
    };

    void doFetch();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [debouncedQuery, tab, page]);

  // Infinite scroll via IntersectionObserver on the sentinel
  useEffect(() => {
    if (!hasNext || !debouncedQuery.trim()) return;

    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !error && !inFlightRef.current) {
          inFlightRef.current = true;
          setPage((p) => p + 1);
        }
      },
      { root: null, rootMargin: "200px", threshold: 0 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNext, error, debouncedQuery]);

  const handleSearchSubmit = () => {
    addRecent(query.trim());
    updateUrl(query, tab);
  };

  const handleTabChange = (newTab: TabId) => {
    setTab(newTab);
    updateUrl(query, newTab);
  };

  const clearSearch = () => {
    setQuery("");
    setPage(1);
  };

  const videos = results.videos as VideoResult[];
  const products = results.products as ProductResult[];
  const hashtags = results.hashtags as HashtagResult[];
  const creators = results.creators as CreatorResult[];
  const brands = results.brands as CreatorResult[];

  const visibleResults = useMemo(() => {
    switch (tab) {
      case "videos":
        return { videos, count: videos.length };
      case "products":
        return { products: products, count: products.length };
      case "hashtags":
        return { hashtags, count: hashtags.length };
      case "creators":
        return { creators, count: creators.length };
      case "brands":
        return { brands, count: brands.length };
      default:
        return { all: true, count: videos.length + products.length + hashtags.length + creators.length + brands.length };
    }
  }, [tab, videos, products, hashtags, creators, brands]);

  return (
    <div className="sr-root" role="main">
      <h1 className="sr-only">Search</h1>
      <div className="sr-shell">
        {/* ── TopBar: back button + search bar ── */}
        <div className="sr-topbar">
          <button
            type="button"
            onClick={goBack}
            className="sr-backbtn"
            aria-label="Back"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <SearchBar
            value={query}
            onChange={setQuery}
            onClear={clearSearch}
            autoFocus={!initialQuery}
          />
          {query.trim() && (
            <button
              type="button"
              onClick={handleSearchSubmit}
              className="sr-topbar-action"
              aria-label="Search"
            >
              <Search size={20} strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* ── Tab filters ── */}
        <div className="sr-tabs">
          {SEARCH_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={cn("sr-tab", tab === t.id && "active")}
              onClick={() => handleTabChange(t.id)}
              aria-pressed={tab === t.id}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ── Main content ── */}
        {!debouncedQuery.trim() ? (
          // Empty state: recent searches + trending
          <div style={{ padding: "12px 16px 0" }}>
            {recent.length > 0 && (
              <>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <h2 className="sr-h2">Recent</h2>
                  <button
                    type="button"
                    onClick={clearRecent}
                    className="sr-clear-all"
                    aria-label="Clear all recent searches"
                  >
                    Clear all
                  </button>
                </div>
                <div className="sr-recent-list">
                  {recent.map((r) => (
                    <div key={r} className="sr-recent-chip">
                      <Clock size={14} className="sr-recent-icon" />
                      <button
                        type="button"
                        className="sr-recent-chip-btn"
                        onClick={() => setQuery(r)}
                      >
                        {r}
                      </button>
                      <button
                        type="button"
                        className="sr-recent-remove"
                        onClick={() => removeRecent(r)}
                        aria-label={`Remove ${r}`}
                      >
                        <X size={14} strokeWidth={1.75} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div style={{ marginTop: recent.length > 0 ? 24 : 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <TrendingUp size={16} color="rgba(245,243,239,.56)" />
                <h2 className="sr-h2" style={{ margin: 0 }}>Trending</h2>
              </div>
              <div className="sr-trending-list">
                {trendingSearches.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="sr-trending-chip"
                    onClick={() => setQuery(t)}
                  >
                    #{t}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          // Results
          <>
            {error ? (
              <div className="sr-empty">
                <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
                <h3 className="sr-empty-title">Search failed</h3>
                <p className="sr-empty-sub">{error}</p>
                <button
                  type="button"
                  onClick={() => setPage(1)}
                  className="sr-retry-btn"
                >
                  Try again
                </button>
              </div>
            ) : loading && page === 1 ? (
              // Initial load skeleton
              tab === "videos" ? (
                <VideoSkeleton count={4} />
              ) : (
                <SkeletonRow count={5} />
              )
            ) : visibleResults.count === 0 ? (
              // No results
              <div className="sr-empty">
                <SearchX size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
                <h3 className="sr-empty-title">No results for &quot;{debouncedQuery}&quot;</h3>
                <p className="sr-empty-sub">Try searching for products, creators, or hashtags on Getnayi.</p>
                <button
                  type="button"
                  onClick={clearSearch}
                  className="sr-retry-btn"
                >
                  Clear search
                </button>
              </div>
            ) : (
              // Render results by tab
              <>
                {tab === "all" || tab === "videos" ? (
                  <div>
                    {(tab === "all" && videos.length > 0) && (
                      <SectionHeader title="Videos" count={tab === "all" ? videos.length : undefined} />
                    )}
                    {videos.length > 0 && (
                      <div className="sr-grid">
                        {videos.map((v) => (
                          <VideoCard key={v.id} v={v} query={debouncedQuery} />
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}

                {tab === "all" || tab === "products" ? (
                  <div>
                    {(tab === "all" && products.length > 0) && (
                      <SectionHeader title="Products" count={products.length} />
                    )}
                    {products.length > 0 && (
                      <>
                        <div className="sr-product-grid">
                          {products.map((p) => (
                            <ProductCard key={p.id} p={p} query={debouncedQuery} />
                          ))}
                        </div>
                        {tab !== "all" && (
                          <div style={{ padding: "0 16px 12px" }}>
                            <span className="sr-sub" style={{ fontSize: 12 }}>
                              {products.length} product{products.length !== 1 ? "s" : ""}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : null}

                {tab === "all" || tab === "hashtags" ? (
                  <div>
                    {(tab === "all" && hashtags.length > 0) && (
                      <SectionHeader title="Hashtags" count={hashtags.length} />
                    )}
                    {hashtags.map((h) => (
                      <HashtagRow
                        key={h.tag}
                        h={h}
                        query={debouncedQuery}
                        onClick={() => router.push(`/h/${encodeURIComponent(h.tag)}`)}
                      />
                    ))}
                  </div>
                ) : null}

                {tab === "all" || tab === "creators" ? (
                  <div>
                    {(tab === "all" && creators.length > 0) && (
                      <SectionHeader title="Creators" count={creators.length} />
                    )}
                    {creators.map((u) => (
                      <CreatorRow
                        key={u.id}
                        u={u}
                        query={debouncedQuery}
                        href={`/creator/${u.id}`}
                      />
                    ))}
                  </div>
                ) : null}

                {tab === "all" || tab === "brands" ? (
                  <div>
                    {(tab === "all" && brands.length > 0) && (
                      <SectionHeader title="Brands" count={brands.length} />
                    )}
                    {brands.map((u) => (
                      <CreatorRow
                        key={u.id}
                        u={u}
                        query={debouncedQuery}
                        href={`/brand/${u.id}`}
                      />
                    ))}
                  </div>
                ) : null}
              </>
            )}

            {/* Load more / End of results */}
            {loading && page > 1 ? (
              tab === "videos" ? (
                <VideoSkeleton count={4} />
              ) : (
                <SkeletonRow count={3} />
              )
            ) : null}

            {!loading && !hasNext && debouncedQuery.trim() && visibleResults.count > 0 ? (
              <div className="sr-end">
                <div className="sr-end-line" />
                <span className="sr-end-text">End of results</span>
                <div className="sr-end-line" />
              </div>
            ) : null}

            {/* Infinite scroll sentinel */}
            <div ref={sentinelRef} />
          </>
        )}
      </div>
    </div>
  );
}