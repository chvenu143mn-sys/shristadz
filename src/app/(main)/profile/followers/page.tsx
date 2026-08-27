"use client";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X, ChevronLeft } from "lucide-react";
import type { Creator } from "@/types";
import { Avatar } from "@/components/ui/Avatar";
import { VirtualList } from "@/components/ui/VirtualList";
import { VerifiedBadge } from "@/components/ui/Badge";
import { apiCreatorCard } from "@/features/feed/mappers";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import "@/features/profile/profile.css";

function FollowRow({ creator }: { creator: Creator }) {
  const router = useRouter();
  const [following, setFollowing] = useState(false);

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
        onClick={() => setFollowing((f) => !f)}
        aria-pressed={following}
        className={following ? "pf-followBtn pf-followBtn--active" : "pf-followBtn pf-followBtn--idle"}
      >
        {following ? "Following" : "Follow"}
      </button>
    </div>
  );
}

export default function FollowersPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const [list, setList] = useState<Creator[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => {
        if (cancelled || !u?.id) return null;
        return fetch(`/api/users/${u.id}/followers`)
          .then((r) => (r.ok ? r.json() : null))
          .then((json) => setList((json?.users ?? []).map(apiCreatorCard)));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
          <button type="button" aria-label="Back" onClick={() => router.back()} className="pf-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <span className="pf-topbar-title">Followers</span>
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
            placeholder="Search followers"
            aria-label="Search followers"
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
      ) : results.length > 0 ? (
        <div className="pf-listBody">
          <VirtualList
            items={results}
            rowKey={(c) => c.id}
            estimateSize={72}
            height="100%"
            rowClassName=""
            renderItem={(c) => <FollowRow creator={c} />}
          />
        </div>
      ) : (
        <div className="pf-empty">
          <DiscoveryPath size={100} variant="inbox" />
          <p className="pf-emptyTitle">{query ? "No results" : "No followers yet"}</p>
          <p className="pf-emptySub">
            {query ? `Nobody matching “${query}” follows you.` : "When people follow you, they'll show up here."}
          </p>
        </div>
      )}
    </main>
  );
}
