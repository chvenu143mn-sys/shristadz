"use client";

import { Search, X, UserX, ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import "@/features/settings/settings.css";

type BlockedUser = {
  id: string;
  name: string;
  username: string;
  avatarUrl?: string;
  blockedAt: string;
};

function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const diff = Date.now() - t;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export default function BlockedUsersPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const [blocked, setBlocked] = useState<BlockedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<BlockedUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/blocks", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!cancelled) {
          setBlocked(Array.isArray(json?.blocked) ? json.blocked : []);
        }
      } catch {
        // leave list empty; unblocking still works per-user
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return blocked;
    return blocked.filter(
      (u) => u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)
    );
  }, [blocked, debouncedQuery]);

  const confirmUnblock = async () => {
    if (!pending) return;
    try {
      const res = await fetch(`/api/blocks/${encodeURIComponent(pending.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("failed");
      setBlocked((prev) => prev.filter((u) => u.id !== pending.id));
    } catch {
      toast("Could not unblock — try again");
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label="Back" onClick={() => router.back()} className="st-backbtn">
            <ChevronLeft size={20} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">Blocked users</h1>
        </div>
      </header>

      <div className="st-searchWrap">
        <div className="st-searchField">
          <span className="st-searchIcon">
            <Search size={17} strokeWidth={2} />
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search blocked users"
            className="st-searchInput"
          />
          {query.length > 0 && (
            <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="st-searchClear">
              <X size={16} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="st-empty">
          <p className="st-emptyTitle">Loading…</p>
        </div>
      ) : blocked.length === 0 ? (
        <div className="st-empty">
          <span className="st-emptyIcon">
            <UserX size={28} strokeWidth={1.75} />
          </span>
          <h2 className="st-emptyTitle">No blocked users</h2>
          <p className="st-emptySub st-emptySub--narrow">
            Users you block will appear here. They won&rsquo;t be able to message you or see your videos.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="st-empty" style={{ paddingTop: 48 }}>
          <p className="st-row-title" style={{ textAlign: "center" }}>
            No results for &ldquo;{query}&rdquo;
          </p>
          <p className="st-help" style={{ marginTop: 6 }}>
            Try a different name or username
          </p>
        </div>
      ) : (
        <div className="st-shell" style={{ padding: 0, marginTop: 12 }}>
          <div className="st-list">
            {filtered.map((user) => (
              <div key={user.id} className="st-mediaRow">
                <Avatar src={user.avatarUrl} alt={user.name} size={44} />
                <div className="st-mediaBody">
                  <p className="st-mediaTitle">{user.name}</p>
                  <p className="st-row-sub">
                    @{user.username} · Blocked {timeAgo(user.blockedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPending(user)}
                  className="st-btn st-btn--secondary st-btn--pill"
                  style={{ padding: "0 16px" }}
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <Sheet open={pending !== null} onOpenChange={() => setPending(null)}>
        {pending && (
          <div className="st-sheetBody">
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
              <Avatar src={pending.avatarUrl} alt={pending.name} size={64} />
              <h3 className="st-sheetTitle" style={{ marginTop: 12 }}>
                Unblock @{pending.username}?
              </h3>
              <p className="st-sheetText">They&rsquo;ll be able to message you and see your videos again.</p>
            </div>
            <div className="st-sheetActions">
              <button type="button" className="st-btn st-btn--secondary st-btn--full" onClick={() => setPending(null)}>
                Cancel
              </button>
              <button type="button" className="st-btn st-btn--primary st-btn--full" onClick={confirmUnblock}>
                Unblock
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
