"use client";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ArrowRight, ChevronLeft, Clock, Search, SearchX, TriangleAlert, X } from "lucide-react";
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
    <Link href={`/feed?v=${v.id}`} className="sr-vcard">
      <span className="sr-vcard__img">
        {v.thumbnailUrl ? (
          <OptimizedImage
            src={optimizedImageUrl(v.thumbnailUrl, { width: 480 })}
            srcSet={responsiveSrcSet(v.thumbnailUrl, { widths: [240, 480] }) || undefined}
            alt={v.title}
            width={480}
            sizes="(max-width: 768px) 50vw, 240px"
          />
        ) : null}
        {duration && <span className="sr-dur">{duration}</span>}
      </span>
      <span className="sr-vcard__id">
        <b>
          <HighlightedText text={v.title} query={query} />
        </b>
        <span>@{creator?.username || "unknown"}</span>
      </span>
    </Link>
  );
}

function ProductRow({ p, query }: { p: ProductResult; query: string }) {
  const store = p.url ? destinationDomain(p.url) : null;
  const canOpen = Boolean(p.url && isAllowedProductUrl(p.url) && store);
  const open = () => {
    if (canOpen && p.url) openStoreLink(p.url);
  };

  return (
    <li>
      <div
        className={`sr-prod${canOpen ? "" : " sr-prod--static"}`}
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
        <span className="sr-prod__img">
          {p.imageUrl ? (
            <OptimizedImage
              src={optimizedImageUrl(p.imageUrl, { width: 160, height: 160, fit: "cover" })}
              srcSet={responsiveSrcSet(p.imageUrl, { widths: [104, 208] }) || undefined}
              alt=""
              width={52}
              height={52}
            />
          ) : null}
        </span>
        <span className="sr-prod__id">
          <b>
            <HighlightedText text={p.title} query={query} />
          </b>
          <span>
            {store}
            {p.price ? ` · ${p.price}` : ""}
          </span>
        </span>
        <ArrowRight size={16} aria-hidden="true" className="sr-prod__go" />
      </div>
    </li>
  );
}

function HashtagRow({ h, query, onClick }: { h: HashtagResult; query: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" className="sr-row" onClick={onClick}>
        <span className="sr-hash" aria-hidden="true">
          #
        </span>
        <span className="sr-row__id">
          <b>
            <HighlightedText text={h.tag} query={query} />
          </b>
          <span>
            {h.videoCount} video{h.videoCount !== 1 ? "s" : ""}
          </span>
        </span>
        <ArrowRight size={16} aria-hidden="true" className="sr-chev" />
      </button>
    </li>
  );
}

function PersonRow({ u, query, href }: { u: CreatorResult; query: string; href: string }) {
  const displayName = u.name || u.username;
  return (
    <li>
      <Link href={href} className="sr-person">
        <span className="sr-person__ava">
          {u.image ? (
            <OptimizedImage
              src={optimizedImageUrl(u.image, { width: 128, height: 128, fit: "cover" })}
              alt=""
              width={48}
              height={48}
            />
          ) : (
            <span className="sr-person__fallback">{u.username?.[0]?.toUpperCase() || "?"}</span>
          )}
        </span>
        <span className="sr-person__id">
          <b>
            <HighlightedText text={displayName} query={query} />
            {u.isVerified ? <VerifiedBadge size={13} /> : null}
          </b>
          <span>@{u.username}</span>
        </span>
        <ArrowRight size={16} aria-hidden="true" className="sr-chev" />
      </Link>
    </li>
  );
}

function SectionHead({ title, count, action }: { title: string; count?: number; action?: React.ReactNode }) {
  return (
    <div className="sr-head">
      <h2>{title}</h2>
      {action ?? (count !== undefined && count > 0 ? <span className="sr-count">{count}</span> : null)}
    </div>
  );
}

function SkeletonRow({ count = 5 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="sr-row">
          <div className="sr-skel sr-skel-avatar" />
          <div className="sr-skel-id">
            <div className="sr-skel-line" style={{ height: 14, width: "60%" }} />
            <div className="sr-skel-line" style={{ height: 12, width: "40%" }} />
          </div>
        </div>
      ))}
    </>
  );
}

function VideoSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="sr-vgrid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="sr-vcard">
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

      {/* ── back + field ── */}
      <header className="sr-bar">
        <button type="button" onClick={goBack} className="sr-back" aria-label="Back">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <div className="sr-field">
          <Search size={17} strokeWidth={1.75} aria-hidden="true" />
          <input
            type="search"
            id="sh-search-q"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products, creators, hashtags"
            autoFocus={!initialQuery}
            aria-label="Search"
            spellCheck={false}
            enterKeyHint="search"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSearchSubmit();
              }
            }}
          />
          {query ? (
            <button type="button" onClick={clearSearch} className="sr-field__x" aria-label="Clear search" tabIndex={-1}>
              <X size={15} strokeWidth={2} />
            </button>
          ) : null}
        </div>
        {query.trim() ? (
          <button type="button" onClick={handleSearchSubmit} className="sr-bar__go" aria-label="Search">
            <Search size={19} strokeWidth={1.75} />
          </button>
        ) : null}
      </header>

      {hasQuery && !loading && !error && visibleResults.count > 0 ? (
        <div className="sr-meta">
          <span>
            {visibleResults.count} result{visibleResults.count !== 1 ? "s" : ""} for <b>&ldquo;{debouncedQuery}&rdquo;</b>
          </span>
        </div>
      ) : null}

      {/* ── segmented tabs ── */}
      <nav className="sr-seg" role="tablist" aria-label="Result types">
        {SEARCH_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={cn("sr-seg__t", tab === t.id && "is-on")}
            onClick={() => handleTabChange(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* ── content ── */}
      {!debouncedQuery.trim() ? (
        <div className="sr-body">
          {recent.length > 0 && (
            <section className="sr-block">
              <SectionHead
                title="Recent"
                action={
                  <button type="button" onClick={clearRecent} className="sr-clear" aria-label="Clear all recent searches">
                    Clear all
                  </button>
                }
              />
              <ul className="sr-recent">
                {recent.map((r) => (
                  <li key={r}>
                    <div className="sr-recent__item">
                      <button type="button" className="sr-recent__row" onClick={() => setQuery(r)}>
                        <Clock size={15} aria-hidden="true" />
                        <span>{r}</span>
                      </button>
                      <button
                        type="button"
                        className="sr-recent__del"
                        onClick={() => removeRecent(r)}
                        aria-label={`Remove ${r}`}
                      >
                        <X size={14} strokeWidth={1.75} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="sr-block">
            <SectionHead title="Trending" count={undefined} action={<span className="sr-eyebrow">24h · India</span>} />
            <div className="sr-chips">
              {trendingSearches.map((t) => (
                <button key={t} type="button" className="sr-chip" onClick={() => setQuery(t)}>
                  #{t}
                </button>
              ))}
            </div>
          </section>

          <p className="sr-hint">
            Results come from what creators posted. Nothing is sponsored here; a person reviewed it.
          </p>
        </div>
      ) : error ? (
        <div className="sr-empty">
          <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" />
          <p className="sr-empty__t">Search failed</p>
          <p className="sr-empty__s">{error}</p>
          <button type="button" onClick={() => setPage(1)} className="sr-empty__cta">
            Try again
          </button>
        </div>
      ) : loading && page === 1 ? (
        tab === "videos" ? (
          <div className="sr-body">
            <VideoSkeleton count={4} />
          </div>
        ) : (
          <div className="sr-body">
            <SkeletonRow count={5} />
          </div>
        )
      ) : visibleResults.count === 0 ? (
        <div className="sr-empty">
          <SearchX size={40} strokeWidth={1.5} aria-hidden="true" />
          <p className="sr-empty__t">No results for &ldquo;{debouncedQuery}&rdquo;</p>
          <p className="sr-empty__s">Try searching for products, creators, or hashtags on Getnayi.</p>
          <button type="button" onClick={clearSearch} className="sr-empty__cta">
            Clear search
          </button>
        </div>
      ) : (
        <div className="sr-body">
          {tab === "all" || tab === "videos" ? (
            <section className="sr-block">
              {tab === "all" && videos.length > 0 && <SectionHead title="Videos" count={videos.length} />}
              {videos.length > 0 && (
                <div className="sr-vgrid">
                  {videos.map((v) => (
                    <VideoCard key={v.id} v={v} query={debouncedQuery} />
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {tab === "all" || tab === "products" ? (
            <section className="sr-block">
              {(tab === "all" && products.length > 0) && <SectionHead title="Products" count={products.length} />}
              {products.length > 0 && (
                <ul className="sr-products">
                  {products.map((p) => (
                    <ProductRow key={p.id} p={p} query={debouncedQuery} />
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {tab === "all" || tab === "hashtags" ? (
            <section className="sr-block">
              {(tab === "all" && hashtags.length > 0) && <SectionHead title="Hashtags" count={hashtags.length} />}
              {hashtags.length > 0 && (
                <ul className="sr-products">
                  {hashtags.map((h) => (
                    <HashtagRow
                      key={h.tag}
                      h={h}
                      query={debouncedQuery}
                      onClick={() => router.push(`/h/${encodeURIComponent(h.tag)}`)}
                    />
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {tab === "all" || tab === "creators" ? (
            <section className="sr-block">
              {(tab === "all" && creators.length > 0) && <SectionHead title="Creators" count={creators.length} />}
              {creators.length > 0 && (
                <ul className="sr-people">
                  {creators.map((u) => (
                    <PersonRow key={u.id} u={u} query={debouncedQuery} href={`/creator/${u.id}`} />
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {tab === "all" || tab === "brands" ? (
            <section className="sr-block">
              {(tab === "all" && brands.length > 0) && <SectionHead title="Brands" count={brands.length} />}
              {brands.length > 0 && (
                <ul className="sr-people">
                  {brands.map((u) => (
                    <PersonRow key={u.id} u={u} query={debouncedQuery} href={`/brand/${u.id}`} />
                  ))}
                </ul>
              )}
            </section>
          ) : null}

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
        </div>
      )}
    </div>
  );
}
