"use client";


import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { Search, X, ChevronLeft, Compass, Upload, Bell, User, Bookmark, Video } from "lucide-react";
import type { Creator } from "@/types";
import { Avatar } from "@/components/ui/Avatar";
import { VirtualList } from "@/components/ui/VirtualList";
import { VerifiedBadge } from "@/components/ui/Badge";
import { apiCreatorCard } from "@/features/feed/mappers";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import "@/features/profile/profile.css";

function FollowingRow({ creator }: { creator: Creator }) {
  const router = useRouter();
  const goBack = useBack();
  const [following, setFollowing] = useState(true);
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

export default function FollowingPage() {
  const router = useRouter();
  const goBack = useBack();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const [list, setList] = useState<Creator[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/users/me/following")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled) setList((json?.users ?? []).map(apiCreatorCard));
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
          <button type="button" aria-label="Back" onClick={goBack} className="pf-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <span className="pf-topbar-title">Following</span>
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
            placeholder="Search following"
            aria-label="Search following"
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
            renderItem={(c) => <FollowingRow creator={c} />}
          />
        </div>
      ) : (
        <div className="pf-empty">
          <div style={{width:50,height:50,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Bell size={23} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          <p className="pf-emptyTitle">{query ? "No results" : "Not following anyone yet"}</p>
          <p className="pf-emptySub">
            {query ? `Nobody matching “${query}” in your following list.` : "When you follow creators, they'll show up here."}
          </p>
        </div>
      )}
    </main>
  );
}
