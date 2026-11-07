"use client";

import { Search, X, UserX, ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { useMemo, useState } from "react";
import { Avatar } from "@/lib/ui/Avatar";
import { Sheet } from "@/lib/ui/Sheet";
import { useToast } from "@/lib/ui/Toast";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useContent } from "@/lib/use-content";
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

export default function BlockedUsersClient({ initialBlocked }: { initialBlocked: BlockedUser[] }) {
  const router = useRouter();
  const goBack = useBack("/settings");
  const { toast } = useToast();
  const { entries: t } = useContent({
    "ui.back_label": "Back",
    "settings.blocked_topbar": "Blocked users",
    "settings.blocked_search_placeholder": "Search blocked users",
    "settings.blocked_clear": "Clear search",
    "settings.blocked_empty_title": "No blocked users",
    "settings.blocked_empty_sub": "Users you block will appear here. They won't be able to message you or see your videos.",
    "settings.blocked_no_results": "No results for “{query}”",
    "settings.blocked_try_other": "Try a different name or username",
    "settings.blocked_unblock": "Unblock",
    "settings.blocked_sheet_title": "Unblock @{username}?",
    "settings.blocked_sheet_text": "They'll be able to message you and see your videos again.",
    "settings.cancel": "Cancel",
  });
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const [blocked, setBlocked] = useState<BlockedUser[]>(initialBlocked);
  const [pending, setPending] = useState<BlockedUser | null>(null);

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
      // Settings renders blockedCount from the server, so drop the client
      // router cache  -  otherwise going back shows the pre-unblock count.
      router.refresh();
    } catch {
      toast("Could not unblock  -  try again", "error");
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label={t["ui.back_label"]} onClick={() => goBack()} className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">{t["settings.blocked_topbar"]}</h1>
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
            placeholder={t["settings.blocked_search_placeholder"]}
            className="st-searchInput"
          />
          {query.length > 0 && (
            <button type="button" aria-label={t["settings.blocked_clear"]} onClick={() => setQuery("")} className="st-searchClear">
              <X size={16} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {blocked.length === 0 ? (
        <div className="st-empty">
          <UserX size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <h2 className="st-emptyTitle">{t["settings.blocked_empty_title"]}</h2>
          <p className="st-emptySub st-emptySub--narrow">
            {t["settings.blocked_empty_sub"]}
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="st-empty" style={{ paddingTop: 48 }}>
          <p className="st-row-title" style={{ textAlign: "center" }}>
            {t["settings.blocked_no_results"].replace("{query}", query)}
          </p>
          <p className="st-help" style={{ marginTop: 6 }}>
            {t["settings.blocked_try_other"]}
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
                  {t["settings.blocked_unblock"]}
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
                {t["settings.blocked_sheet_title"].replace("{username}", pending.username)}
              </h3>
              <p className="st-sheetText">{t["settings.blocked_sheet_text"]}</p>
            </div>
            <div className="st-sheetActions">
              <button type="button" className="st-btn st-btn--secondary st-btn--full" onClick={() => setPending(null)}>
                {t["settings.cancel"]}
              </button>
              <button type="button" className="st-btn st-btn--primary st-btn--full" onClick={confirmUnblock}>
                {t["settings.blocked_unblock"]}
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
