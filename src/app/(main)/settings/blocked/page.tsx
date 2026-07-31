"use client";

import { ChevronLeft, Search, X, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";

type BlockedUser = {
  id: string;
  name: string;
  username: string;
  avatarUrl?: string;
  blockedAt: string;
};

const initialBlocked: BlockedUser[] = [
  {
    id: "b1",
    name: "Rohan Kapoor",
    username: "rohan.k",
    avatarUrl:
      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=100&h=100&q=80",
    blockedAt: "2 weeks ago",
  },
  {
    id: "b2",
    name: "Spam Deals",
    username: "spamdeals99",
    blockedAt: "1 month ago",
  },
  {
    id: "b3",
    name: "Aisha M",
    username: "aisham",
    avatarUrl:
      "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=100&h=100&q=80",
    blockedAt: "3 months ago",
  },
];

export default function BlockedUsersPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [blocked, setBlocked] = useState<BlockedUser[]>(initialBlocked);
  const [pending, setPending] = useState<BlockedUser | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return blocked;
    return blocked.filter(
      (u) => u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)
    );
  }, [blocked, query]);

  const confirmUnblock = () => {
    if (!pending) return;
    setBlocked((prev) => prev.filter((u) => u.id !== pending.id));
    setPending(null);
  };

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-xl"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="flex items-center gap-1 px-2 pb-3 pt-3">
          <button
            type="button"
            aria-label="Back"
            onClick={() => router.back()}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink transition-colors duration-state ease-calm hover:bg-white/8 active:bg-white/12"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="text-title font-bold tracking-tight">Blocked users</h1>
        </div>

        <div className="px-4 pb-3">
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
                <X size={14} strokeWidth={2.5} />
              </button>
            )}
          </div>
        </div>
      </header>

      {blocked.length === 0 ? (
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
                  @{user.username} · Blocked {user.blockedAt}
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
