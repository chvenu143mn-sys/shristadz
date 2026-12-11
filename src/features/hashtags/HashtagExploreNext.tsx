"use client";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ChevronLeft, Search, X, Hash, Clock, TrendingUp } from "lucide-react";
import Link from "next/link";
import "./hashtags-explore.css";
import { apiErrorMessage } from "@/lib/api-error";

const TRENDING_LIMIT = 20;
const DEBOUNCE_MS = 300;
const RECENT_STORAGE_KEY = "getnayi:search-history";
const MAX_RECENT = 8;

interface HashtagResult {
  tag: string;
  videoCount: number;
  viewCount: number;
}

interface HashtagResponse {
  hashtags: HashtagResult[];
  nextPage: number | null;
  hasNext: boolean;
}

// Single-flight: concurrent identical queries share one network request
const inFlight = new Map<string, Promise<HashtagResponse | { error: string }>>();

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

  const persist = (newQueries: string[]) => {
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(newQueries.slice(0, MAX_RECENT)));
    } catch {
      // Recents are convenience only; a quota error must not fail the hashtag query.
    }
    setQueries(newQueries.slice(0, MAX_RECENT));
  };

  const add = useCallback((q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setQueries((prev) => {
      const next = [trimmed, ...prev.filter((x) => x !== trimmed)];
      persist(next);
      return next.slice(0, MAX_RECENT);
    });
  }, []);

  const remove = useCallback((q: string) => {
    setQueries((prev) => {
      const next = prev.filter((x) => x !== q);
      persist(next);
      return next;
    });
  }, []);

  const clear = useCallback(() => persist([]), []);

  return { queries, add, remove, clear };
}

function fetchTrending(query: string, page: number): Promise<HashtagResponse | { error: string }> {
  const cacheKey = `${query}:${page}`;
  const existing = inFlight.get(cacheKey);
  if (existing) return existing;

  const params = new URLSearchParams({
    limit: String(TRENDING_LIMIT),
    page: String(page),
  });
  if (query) params.set("q", query);

  const promise = fetch(`/api/hashtags/trending?${params}`, {
    signal: AbortSignal.timeout(10_000),
  })
    .then(async (r) => {
      if (!r.ok) {
        const data = await r.json().catch(() => null);
        // Both error envelopes are live on this route's siblings  -  a plain
        // string and `{code, message}`. Reading only `.message` swallowed the
        // server diagnostic whenever the string shape won.
        throw new Error(apiErrorMessage(data?.error, `Request failed (${r.status})`));
      }
      return r.json() as Promise<HashtagResponse>;
    })
    .catch((err) => ({ error: err instanceof Error ? err.message : String(err) }));

  inFlight.set(cacheKey, promise);
  promise.finally(() => inFlight.delete(cacheKey));
  return promise;
}

function TrendingCard({ h, onClick }: { h: HashtagResult; onClick: () => void }) {
  return (
    <button type="button" className="hn-card" onClick={onClick}>
      <div className="hn-card-dot">
        <Hash size={20} className="hn-hash-icon" />
      </div>
      <div className="hn-card-meta">
        <span className="hn-card-tag">#{h.tag}</span>
        <span className="hn-card-stats">{h.videoCount} video{h.videoCount !== 1 ? "s" : ""}</span>
      </div>
    </button>
  );
}

function SkeletonCard({ count = 8 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="hn-card">
          <div className="hn-skel hn-skel-dot" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="hn-skel hn-skel-line" style={{ height: 14, width: "60%", borderRadius: "var(--radius-rsm)", marginBottom: 4 }} />
            <div className="hn-skel hn-skel-line" style={{ height: 12, width: "40%", borderRadius: "var(--radius-rsm)" }} />
          </div>
        </div>
      ))}
    </>
  );
}

function RecentRow({ r, onClick, onRemove }: { r: string; onClick: () => void; onRemove: () => void }) {
  return (
    <div className="hn-recent-chip">
      <Clock size={14} className="hn-recent-icon" />
      <button type="button" className="hn-recent-chip-btn" onClick={onClick}>
        {r}
      </button>
      <button
        type="button"
        className="hn-recent-remove"
        onClick={onRemove}
        aria-label={`Remove ${r}`}
      >
        <X size={14} strokeWidth={1.75} />
      </button>
    </div>
  );
}

export function HashtagExploreNext() {
  const params = useSearchParams();
  const initialQuery = params.get("q") ?? "";
  const router = useRouter();
  const goBack = useBack("/discover");

  const [query, setQuery] = useState(initialQuery);
  const [pageState, setPageState] = useState({ key: initialQuery, page: 1 });
  const [hashtags, setHashtags] = useState<HashtagResult[]>([]);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const debouncedQuery = useDebounce(query, DEBOUNCE_MS);
  const { queries: recent, add: addRecent, remove: removeRecent, clear: clearRecent } = useRecentSearches();
  const hasQuery = debouncedQuery.trim().length > 0;
  const page = pageState.key === debouncedQuery ? pageState.page : 1;
  const setPage = useCallback(
    (next: (current: number) => number) => {
      setPageState((prev) => ({
        key: debouncedQuery,
        page: next(prev.key === debouncedQuery ? prev.page : 1),
      }));
    },
    [debouncedQuery]
  );

  // Reset pagination when query changes
  useEffect(() => {
    setPageState({ key: debouncedQuery, page: 1 });
    setHashtags([]);
    setHasNext(false);
  }, [debouncedQuery]);

  // Fetch trending on mount / page / query change
  useEffect(() => {
    let cancelled = false;
    const doFetch = async () => {
      if (hasQuery && page === 1) {
        // When user is typing, keep the last results but show search-mode indicator
        setHashtags([]);
      }

      setLoading(true);
      setError(null);
      try {
        const res = await fetchTrending(debouncedQuery, page);
        if (cancelled) return;
        if ("error" in res) {
          setError(res.error || "Failed to load hashtags");
        } else {
          const incoming: HashtagResult[] = res.hashtags ?? [];
          if (page === 1) {
            setHashtags(incoming);
          } else {
            setHashtags((prev) => [...prev, ...incoming]);
          }
          setHasNext(res.hasNext ?? false);
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void doFetch();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, page, retryToken, hasQuery]);

  // Infinite scroll via IntersectionObserver on the sentinel
  useEffect(() => {
    if (!hasNext || hasQuery) return;

    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loading && !error) {
          setPage((p) => p + 1);
        }
      },
      { root: null, rootMargin: "200px", threshold: 0 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNext, loading, error, hasQuery, setPage]);

  const handleSearch = () => {
    if (debouncedQuery.trim()) {
      addRecent(debouncedQuery.trim());
    }
  };

  const handleCardClick = (tag: string) => {
    if (query.trim()) {
      addRecent(query.trim());
    }
    router.push(`/h/${encodeURIComponent(tag)}`);
  };

  const clearSearch = () => {
    setQuery("");
    setPage(() => 1);
  };

  const visibleHashtags = hashtags;

  return (
    <div className="hn-root">
      <div className="hn-shell">
        {/* ── TopBar ── */}
        <div className="hn-topbar">
          <button
            type="button"
            onClick={goBack}
            className="hn-backbtn"
            aria-label="Back"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="hn-searchField">
            <Search size={18} strokeWidth={1.75} className="hn-searchIcon" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search hashtags"
              className="hn-input"
              aria-label="Search hashtags"
              spellCheck={false}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSearch();
              }}
            />
            {query ? (
              <button
                type="button"
                onClick={clearSearch}
                className="hn-inputClear"
                aria-label="Clear search"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            ) : null}
          </div>
          {query.trim() && (
            <button
              type="button"
              onClick={handleSearch}
              className="hn-topbar-action"
              aria-label="Search"
            >
              <Search size={20} strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* ── Content ── */}
        {!hasQuery ? (
          // Empty state: recent searches + trending
          <div style={{ padding: "12px 16px 0" }}>
            {recent.length > 0 && (
              <>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <h2 className="hn-h2">Recent searches</h2>
                  <button
                    type="button"
                    onClick={clearRecent}
                    className="hn-clear-all"
                    aria-label="Clear all recent searches"
                  >
                    Clear all
                  </button>
                </div>
                <div className="hn-recent-list">
                  {recent.map((r) => (
                    <RecentRow
                      key={r}
                      r={r}
                      onClick={() => setQuery(r)}
                      onRemove={() => removeRecent(r)}
                    />
                  ))}
                </div>
              </>
            )}

            <div style={{ marginTop: recent.length > 0 ? 24 : 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <TrendingUp size={16} style={{ color: "var(--hn-ink-3)" }} />
                <h2 className="hn-h2" style={{ margin: 0 }}>
                  Trending hashtags
                </h2>
              </div>

              {error ? (
                <div className="hn-empty">
                  <div className="hn-empty-icon">
                    <X size={24} />
                  </div>
                  <h3 className="hn-empty-title">Couldn&apos;t load hashtags</h3>
                  <p className="hn-empty-sub">{error}</p>
                  <button
                    type="button"
                    onClick={() => setRetryToken((t) => t + 1)}
                    className="hn-retry-btn"
                  >
                    Try again
                  </button>
                </div>
              ) : loading && page === 1 ? (
                <div className="hn-grid">
                  <SkeletonCard count={8} />
                </div>
              ) : visibleHashtags.length === 0 ? (
                <div className="hn-empty">
                  <div className="hn-empty-icon">
                    <Hash size={24} />
                  </div>
                  <h3 className="hn-empty-title">No hashtags yet</h3>
                  <p className="hn-empty-sub">
                    Be the first to tag a video with a hashtag.
                  </p>
                </div>
              ) : (
                <>
                  <div className="hn-grid">
                    {visibleHashtags.map((h) => (
                      <TrendingCard key={h.tag} h={h} onClick={() => handleCardClick(h.tag)} />
                    ))}
                  </div>

                  {/* Infinite scroll sentinel */}
                  <div ref={sentinelRef} />

                  {loading && page > 1 ? <SkeletonCard count={4} /> : null}

                  {!loading && !hasNext && visibleHashtags.length > 0 ? (
                    <div className="hn-end">
                      <div className="hn-end-line" />
                      <span className="hn-end-text">End of hashtags</span>
                      <div className="hn-end-line" />
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>
        ) : (
          // Search results mode
          <div style={{ padding: "12px 16px 0" }}>
            <h2 className="hn-h2" style={{ margin: "0 0 12px 0" }}>
              Results for &quot;{debouncedQuery}&quot;
            </h2>

            {error ? (
              <div className="hn-empty">
                <div className="hn-empty-icon">
                  <X size={24} />
                </div>
                <h3 className="hn-empty-title">Search failed</h3>
                <p className="hn-empty-sub">{error}</p>
                <button
                  type="button"
                  onClick={() => setRetryToken((t) => t + 1)}
                  className="hn-retry-btn"
                >
                  Try again
                </button>
              </div>
            ) : loading && page === 1 ? (
              <div className="hn-grid">
                <SkeletonCard count={6} />
              </div>
            ) : visibleHashtags.length === 0 ? (
              <div className="hn-empty">
                <div className="hn-empty-icon">
                  <Search size={24} />
                </div>
                <h3 className="hn-empty-title">No hashtags found</h3>
                <p className="hn-empty-sub">
                  Try searching for a different keyword.
                </p>
                <button
                  type="button"
                  onClick={clearSearch}
                  className="hn-retry-btn"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <>
                <div className="hn-grid">
                  {visibleHashtags.map((h) => (
                    <TrendingCard key={h.tag} h={h} onClick={() => handleCardClick(h.tag)} />
                  ))}
                </div>

                {/* Infinite scroll sentinel */}
                <div ref={sentinelRef} />

                {loading && page > 1 ? <SkeletonCard count={4} /> : null}

                {!loading && !hasNext && visibleHashtags.length > 0 ? (
                  <div className="hn-end">
                    <div className="hn-end-line" />
                    <span className="hn-end-text">End of results</span>
                    <div className="hn-end-line" />
                  </div>
                ) : null}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
