"use client";

import { Search, X, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { TopBar } from "@/components/ui/TopBar";
import { useToast } from "@/components/ui/Toast";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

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
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <TopBar title="Blocked users" showBack onBack={() => router.back()} />

      <div className="px-4 pb-3 pt-3">
        <div className="flex h-10 items-center gap-2.5 rounded-full bg-surface-2 px-3.5 transition-colors duration-state ease-calm focus-within:bg-surface-2 focus-within:ring-1 focus-within:ring-line-strong">
          <Search size={17} strokeWidth={2} className="shrink-0 text-ink-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search blocked users"
            className="min-w-0 flex-1 bg-transparent text-body text-ink placeholder:text-ink-3 focus:outline-none"
          />
          {query.length > 0 && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink"
            >
              <X size={16} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center px-6 pb-16 pt-24 text-center">
          <h2 className="text-headline text-ink">Loading…</h2>
        </div>
      ) : blocked.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 pb-16 pt-24 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-surface-2">
            <UserX size={28} strokeWidth={1.75} className="text-ink-3" />
          </span>
          <h2 className="mt-5 text-headline text-ink">No blocked users</h2>
          <p className="mt-2 max-w-[260px] text-body text-ink-3">
            Users you block will appear here. They won&rsquo;t be able to message you or see your
            videos.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="px-6 pb-16 pt-16 text-center">
          <p className="text-body text-ink-2">No results for &ldquo;{query}&rdquo;</p>
          <p className="mt-1 text-caption text-ink-3">Try a different name or username</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {filtered.map((user) => (
            <li key={user.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar src={user.avatarUrl} alt={user.name} size={44} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-semibold text-ink">{user.name}</p>
                <p className="truncate text-caption text-ink-3">
                  @{user.username} · Blocked {timeAgo(user.blockedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPending(user)}
                className="h-9 shrink-0 rounded-full border border-line px-4 text-label text-ink transition-colors duration-state ease-calm hover:bg-white/8 active:scale-[0.98] active:bg-white/12"
              >
                Unblock
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={pending !== null} onOpenChange={() => setPending(null)}>
        {pending && (
          <div className="px-6 pb-8 pt-2">
            <div className="flex flex-col items-center text-center">
              <Avatar src={pending.avatarUrl} alt={pending.name} size={64} />
              <h3 className="mt-4 text-headline text-ink">Unblock @{pending.username}?</h3>
              <p className="mt-2 text-body text-ink-2">
                They&rsquo;ll be able to message you and see your videos again.
              </p>
            </div>
            <div className="mt-6 flex gap-3">
              <Button variant="secondary" fullWidth onClick={() => setPending(null)}>
                Cancel
              </Button>
              <Button variant="primary" fullWidth onClick={confirmUnblock}>
                Unblock
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </main>
  );
}
