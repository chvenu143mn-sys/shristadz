"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Settings, Grid3x3, Bookmark, Heart, Share2, ChevronLeft } from "lucide-react";
import { feed } from "@/features/feed";
import { formatCount } from "@/utils/format";
import { useShare } from "@/hooks";
import { useToast } from "@/components/ui/Toast";
import { Avatar } from "@/components/ui/Avatar";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/utils/cn";

type Me = { id: string; username: string; name: string | null; image: string | null; bio: string | null; isAdmin: boolean; email: string; followerCount: number } | null;

const tabs = [
  { id: "posts", label: "Posts", icon: Grid3x3 },
  { id: "saved", label: "Saved", icon: Bookmark },
  { id: "liked", label: "Liked", icon: Heart },
] as const;

type TabId = (typeof tabs)[number]["id"];

const emptyHints: Record<TabId, string> = {
  posts: "Videos you post will show up here.",
  saved: "Videos you save will show up here.",
  liked: "Videos you like will show up here.",
};

export default function ProfilePage() {
  const [tab, setTab] = useState<TabId>("posts");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [me, setMe] = useState<Me>(undefined as unknown as Me);
  const router = useRouter();
  const share = useShare();
  const { toast } = useToast();

  useEffect(() => {
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => setMe(u ?? null))
      .catch(() => setMe(null));
  }, []);

  const myVideos = me ? feed.filter((v) => v.creator.username === me.username) : [];
  const videos = tab === "posts" ? myVideos : feed;

  if (me === undefined) return <main className="min-h-[100dvh] bg-bg" />;
  if (me === null) {
    if (typeof window !== "undefined") router.replace("/login");
    return null;
  }

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 flex items-center justify-between bg-bg/85 px-4 py-3 backdrop-blur-xl"
        style={{ paddingTop: "calc(12px + env(safe-area-inset-top))" }}
      >
        <span className="text-caption font-medium text-ink-2">@{me.username}</span>
        <button
          type="button"
          aria-label="Settings"
          onClick={() => setSettingsOpen(true)}
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-white/8 hover:text-ink"
        >
          <Settings size={19} strokeWidth={1.75} />
        </button>
      </header>

      <div className="px-4 pt-2">
        <div className="flex items-start gap-4">
          <Avatar src={me.image ?? undefined} alt={me.name ?? me.username} size={80} />
          <div className="min-w-0 flex-1 pt-1">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-title font-bold tracking-tight">{me.name ?? me.username}</h1>
            </div>
            <p className="mt-0.5 text-body text-ink-2">{me.bio ?? ""}</p>
          </div>
        </div>

        <div className="mt-4 flex gap-6">
          {[
            { label: "Posts", value: myVideos.length, href: null },
            { label: "Followers", value: me.followerCount, href: "/profile/followers" },
            { label: "Likes", value: formatCount(myVideos.reduce((s, v) => s + v.likes, 0)), href: null },
          ].map((s) =>
            s.href ? (
              <button
                key={s.label}
                type="button"
                onClick={() => router.push(s.href as string)}
                className="rounded-rsm text-left transition-opacity duration-state ease-calm hover:opacity-80 active:opacity-60"
              >
                <div className="text-headline font-bold tabular-nums">{s.value}</div>
                <div className="text-caption text-ink-3">{s.label}</div>
              </button>
            ) : (
              <div key={s.label}>
                <div className="text-headline font-bold tabular-nums">{s.value}</div>
                <div className="text-caption text-ink-3">{s.label}</div>
              </div>
            )
          )}
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => router.push("/profile/edit")}
            className="flex-1 rounded-full bg-surface-2 py-2.5 text-label text-ink transition-colors duration-state ease-calm hover:bg-white/12 active:scale-[0.98]"
          >
            Edit profile
          </button>
          <button
            type="button"
            aria-label="Share profile"
            onClick={() =>
              share({
                title: `${me.name ?? me.username} on Getnayi`,
                url: `${typeof window !== "undefined" ? window.location.origin : ""}/profile`,
              })
            }
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-ink-2 hover:bg-white/8 hover:text-ink"
          >
            <Share2 size={18} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <nav className="mt-5 flex border-b border-line" aria-label="Profile tabs">
        {tabs.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-1 items-center justify-center gap-1.5 py-3 text-caption font-medium transition-colors duration-state ease-calm",
                active ? "text-ink" : "text-ink-3"
              )}
            >
              <Icon size={16} strokeWidth={active ? 2 : 1.75} />
              {label}
              {active && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-white" />}
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-3 gap-0.5 pt-0.5">
        {videos.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => router.push(`/feed?v=${v.id}`)}
            className="group relative aspect-[3/4] overflow-hidden bg-surface-2"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={v.posterUrl}
              alt=""
              className="h-full w-full object-cover transition-transform duration-state ease-calm group-active:scale-[0.98]"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-1.5">
              <div className="flex items-center gap-1 text-micro text-ink">
                <Heart size={10} strokeWidth={2} fill="currentColor" className="text-like" />
                <span className="tabular-nums">{formatCount(v.likes)}</span>
              </div>
            </div>
          </button>
        ))}
      </div>

      {videos.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <p className="text-headline">Nothing here yet</p>
          <p className="mt-1 text-body text-ink-3">{emptyHints[tab]}</p>
        </div>
      )}

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <div className="px-5 pb-6 pt-1">
          <h2 className="mb-4 text-headline">Settings</h2>
          <div className="space-y-1">
            {[
              { label: "Account", action: () => toast("Account settings") },
              { label: "Privacy", action: () => toast("Privacy settings") },
              { label: "Notifications", action: () => toast("Notification settings") },
              { label: "Security", action: () => toast("Security settings") },
              { label: "Blocked users", action: () => toast("No blocked users") },
              { label: "Report history", action: () => toast("No reports yet") },
              { label: "Help & support", action: () => toast("Support") },
              { label: "Terms", action: () => toast("Terms of service") },
              { label: "Privacy policy", action: () => toast("Privacy policy") },
              { label: "About Getnayi", action: () => toast("Getnayi v1.0") },
            ].map((row) => (
              <button
                key={row.label}
                type="button"
                onClick={row.action}
                className="flex w-full items-center justify-between rounded-rmd py-3 text-left text-body text-ink hover:bg-white/5"
              >
                {row.label}
                <ChevronLeft size={18} strokeWidth={1.75} className="rotate-180 text-ink-3" />
              </button>
            ))}
            <div className="my-2 h-px bg-line" />
            <button
              type="button"
              onClick={async () => {
                const { signOut } = await import("@/lib/supabase/actions");
                await signOut();
              }}
              className="flex w-full items-center rounded-rmd py-3 text-left text-body text-ink hover:bg-white/5"
            >
              Sign out
            </button>
          </div>
        </div>
      </Sheet>

    </main>
  );
}
