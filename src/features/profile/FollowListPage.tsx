"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { Search, X, ChevronLeft, User, TriangleAlert } from "lucide-react";
import type { Creator } from "@/types";
import { Avatar } from "@/lib/ui/Avatar";
import { VirtualList } from "@/lib/ui/VirtualList";
import { VerifiedBadge } from "@/lib/ui/Badge";
import { useOptionalToast } from "@/lib/ui/Toast";
import { apiCreatorCard } from "@/features/feed/mappers";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import "@/features/profile/profile.css";
import "@/features/operate/operate.css";

export type FollowRelationship = "followers" | "following";

type RelationshipConfig = {
  endpoint: string;
  initialFollowing: boolean;
  title: string;
  searchLabel: string;
  error: string;
  emptyTitle: string;
  emptySub: string;
  queryEmptySub: (query: string) => string;
};

const RELATIONSHIPS: Record<FollowRelationship, RelationshipConfig> = {
  followers: {
    endpoint: "/api/users/me/followers",
    initialFollowing: false,
    title: "Followers",
    searchLabel: "Search followers",
    error: "Couldn't load your followers. Try again.",
    emptyTitle: "No followers yet",
    emptySub: "When people follow you, they'll show up here.",
    queryEmptySub: (query) => `Nobody matching “${query}” follows you.`,
  },
  following: {
    endpoint: "/api/users/me/following",
    initialFollowing: true,
    title: "Following",
    searchLabel: "Search following",
    error: "Couldn't load who you follow. Try again.",
    emptyTitle: "Not following anyone yet",
    emptySub: "When you follow creators, they'll show up here.",
    queryEmptySub: (query) => `Nobody matching “${query}” in your following list.`,
  },
};

function FollowRow({ creator, initiallyFollowing }: { creator: Creator; initiallyFollowing: boolean }) {
  const router = useRouter();
  const toastCtx = useOptionalToast();
  const [following, setFollowing] = useState(initiallyFollowing);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (busy) return;
    const next = !following;
    setFollowing(next);
    setBusy(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(creator.id)}/follow`, { method: "POST" });
      if (!res.ok) throw new Error("follow failed");
      const j = await res.json().catch(() => null);
      if (typeof j?.following === "boolean") setFollowing(j.following);
    } catch {
      setFollowing(!next);
      toastCtx?.toast(
        next ? `Couldn't follow ${creator.displayName}. Try again.` : `Couldn't unfollow ${creator.displayName}. Try again.`,
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pf-row">
      <button
        type="button"
        onClick={() => router.push(`/creator/${creator.id}`)}
        aria-label={`View ${creator.displayName}'s profile`}
        className="pf-rowAvatarBtn"
      >
        <Avatar src={creator.avatarUrl} alt={creator.displayName} size={44} />
      </button>

      <button
        type="button"
        onClick={() => router.push(`/creator/${creator.id}`)}
        className="pf-rowBody"
      >
        <span className="pf-rowNameRow">
          <span className="pf-rowName">{creator.displayName}</span>
          {creator.verified && <VerifiedBadge size={13} />}
        </span>
        <span className="pf-rowMeta">
          @{creator.username} · {creator.followers} followers
        </span>
      </button>

      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={following}
        className={following ? "pf-followBtn pf-followBtn--active" : "pf-followBtn pf-followBtn--idle"}
      >
        {following ? "Following" : "Follow"}
      </button>
    </div>
  );
}

export function FollowListPage({ relationship }: { relationship: FollowRelationship }) {
  const cfg = RELATIONSHIPS[relationship];
  const router = useRouter();
  const goBack = useBack();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const [list, setList] = useState<Creator[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const loadMoreAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetch(cfg.endpoint, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error("request failed");
        return r.json();
      })
      .then((json) => {
        if (controller.signal.aborted) return;
        setList((json?.users ?? []).map(apiCreatorCard));
        setNextCursor(typeof json?.nextCursor === "string" ? json.nextCursor : null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(cfg.error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      loadMoreAbort.current?.abort();
    };
  }, [attempt, cfg.endpoint, cfg.error]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(false);
    loadMoreAbort.current?.abort();
    const controller = new AbortController();
    loadMoreAbort.current = controller;
    try {
      const res = await fetch(`${cfg.endpoint}?cursor=${encodeURIComponent(nextCursor)}`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!res.ok) throw new Error("request failed");
      const json = await res.json();
      if (controller.signal.aborted) return;
      setList((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...(json?.users ?? []).map(apiCreatorCard).filter((c: Creator) => !seen.has(c.id))];
      });
      setNextCursor(typeof json?.nextCursor === "string" ? json.nextCursor : null);
    } catch {
      if (controller.signal.aborted) return;
      setMoreError(true);
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  };

  const results = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) => c.displayName.toLowerCase().includes(q) || c.username.toLowerCase().includes(q)
    );
  }, [debouncedQuery, list]);

  return (
    <main className="pf-list-root">
      <div className="pf-topbar">
        <div className="pf-topbar-left">
          <button type="button" aria-label="Back" onClick={goBack} className="pf-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <span className="pf-topbar-title">{cfg.title}</span>
        </div>
        <div className="pf-topbar-right">
          <span className="pf-topbar-count">{list.length}</span>
        </div>
      </div>

      <div className="pf-searchWrap">
        <div className="pf-searchField">
          <span className="pf-searchIcon">
            <Search size={16} strokeWidth={1.75} />
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={cfg.searchLabel}
            aria-label={cfg.searchLabel}
            className="pf-searchInput"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="pf-searchClear"
            >
              <X size={15} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="pf-listLoading">Loading…</div>
      ) : error ? (
        <div className="op-empty">
          <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="op-empty-title">Something went wrong</p>
          <p className="op-empty-sub">{error}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="op-btn-accent" style={{ marginTop: 16 }}>
            Retry
          </button>
        </div>
      ) : results.length > 0 ? (
        <>
          <div className="pf-listBody">
            <VirtualList
              items={results}
              rowKey={(c) => c.id}
              estimateSize={72}
              height="100%"
              rowClassName=""
              renderItem={(c) => <FollowRow creator={c} initiallyFollowing={cfg.initialFollowing} />}
            />
          </div>
          {nextCursor && (
            <div style={{ display: "flex", justifyContent: "center", padding: "12px 0 16px" }}>
              <button type="button" onClick={loadMore} disabled={loadingMore} className="op-btn-accent">
                {moreError ? "Couldn't load more. Retry" : loadingMore ? "Loading…" : "Load more"}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="pf-empty">
          <User size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="pf-emptyTitle">{query ? "No results" : cfg.emptyTitle}</p>
          <p className="pf-emptySub">
            {query ? cfg.queryEmptySub(query) : cfg.emptySub}
          </p>
        </div>
      )}
    </main>
  );
}
