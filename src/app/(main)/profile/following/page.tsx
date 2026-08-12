"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Search, X } from "lucide-react";
import type { Creator } from "@/types";
import { Avatar } from "@/components/ui/Avatar";
import { VirtualList } from "@/components/ui/VirtualList";
import { VerifiedBadge } from "@/components/ui/Badge";
import { cn } from "@/utils/cn";
import { apiCreatorCard } from "@/features/feed/mappers";

function FollowingRow({ creator }: { creator: Creator }) {
  const router = useRouter();
  const [following, setFollowing] = useState(true);

  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <button
        type="button"
        onClick={() => router.push(`/creator/${creator.id}`)}
        aria-label={`View ${creator.displayName}'s profile`}
        className="shrink-0 rounded-full transition-transform duration-state ease-calm active:scale-95"
      >
        <Avatar src={creator.avatarUrl} alt={creator.displayName} size={44} />
      </button>

      <button
        type="button"
        onClick={() => router.push(`/creator/${creator.id}`)}
        className="min-w-0 flex-1 text-left"
      >
        <span className="flex items-center gap-1">
          <span className="truncate text-label font-semibold text-ink">
            {creator.displayName}
          </span>
          {creator.verified && <VerifiedBadge size={13} />}
        </span>
        <span className="mt-0.5 block truncate text-caption text-ink-3">
          @{creator.username} Â· {creator.followers} followers
        </span>
      </button>

      <button
        type="button"
        onClick={() => setFollowing((f) => !f)}
        aria-pressed={following}
        className={cn(
          "h-9 shrink-0 rounded-full px-4 text-label font-semibold transition-all duration-state ease-calm active:scale-[0.97]",
          following
            ? "border border-line text-ink hover:bg-surface-2"
            : "bg-ink text-bg hover:opacity-90 active:opacity-80"
        )}
      >
        {following ? "Following" : "Follow"}
      </button>
    </div>
  );
}

export default function FollowingPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [list, setList] = useState<Creator[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => {
        if (cancelled || !u?.id) return null;
        return fetch(`/api/users/${u.id}/following`)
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
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q)
    );
  }, [query, list]);

  return (
    <main className="flex min-h-[100dvh] flex-col pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-header flex shrink-0 items-center gap-1 border-b border-line bg-bg px-2 py-2.5"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink active:scale-95"
        >
          <ChevronLeft size={22} strokeWidth={1.75} />
        </button>
        <h1 className="ml-1 text-headline">Following</h1>
        <span className="ml-2 text-caption text-ink-3 tabular-nums">{list.length}</span>
      </header>

      <div className="shrink-0 px-4 pt-2">
        <div className="relative">
          <Search
            size={16}
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search following"
            aria-label="Search following"
            className="w-full rounded-full border border-line bg-surface py-2.5 pl-9 pr-9 text-body text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none transition-colors duration-state ease-calm [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
            >
              <X size={15} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center py-24 text-caption text-ink-3">
          Loadingâ€¦
        </div>
      ) : results.length > 0 ? (
        <div className="min-h-0 flex-1">
          <VirtualList
            items={results}
            rowKey={(c) => c.id}
            estimateSize={72}
            height="100%"
            rowClassName="border-b border-line/50"
            renderItem={(c) => <FollowingRow creator={c} />}
          />
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
          <p className="text-headline">
            {query ? "No results" : "Not following anyone yet"}
          </p>
          <p className="mt-1 text-body text-ink-3">
            {query
              ? `Nobody matching â€œ${query}â€ in your following list.`
              : "When you follow creators, they'll show up here."}
          </p>
        </div>
      )}
    </main>
  );
}
