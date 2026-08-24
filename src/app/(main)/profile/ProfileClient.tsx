"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Settings, Grid3x3, Bookmark, Heart, Share2, Camera, SquarePen, Mail, Shield, SlidersHorizontal, Languages, EyeOff, UserMinus, HelpCircle, FileText, Info, Trash2, LogOut, ChevronLeft, Film, Globe, Bell, Flag } from "lucide-react";
import type { VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { useShare } from "@/hooks";
import { useToast } from "@/components/ui/Toast";
import { Avatar } from "@/components/ui/Avatar";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { Sheet } from "@/components/ui/Sheet";
import { TopBar } from "@/components/ui/TopBar";
import { cn } from "@/utils/cn";
import { referralShareUrl, userShareUrl } from "@/lib/share";

export type Me = {
  id: string;
  username: string;
  name: string | null;
  image: string | null;
  bio: string | null;
  email: string;
  followerCount: number;
  referralCode?: string | null;
  referralCount?: number;
};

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

export function ProfileClient({
  me,
  postVideos,
  savedVideos,
  likedVideos,
}: {
  me: Me;
  postVideos: VideoPost[];
  likedVideos: VideoPost[];
  savedVideos: VideoPost[];
}) {
  const [tab, setTab] = useState<TabId>("posts");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const router = useRouter();
  const share = useShare();
  const { toast } = useToast();

  const videos = tab === "posts" ? postVideos : tab === "saved" ? savedVideos : likedVideos;
  const totalLikes = postVideos.reduce((s, v) => s + v.likes, 0);

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <TopBar
        title="Profile"
        right={
          <button
            type="button"
            aria-label="Settings"
            onClick={() => setSettingsOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <Settings size={19} strokeWidth={1.75} />
          </button>
        }
      />

      <div className="px-4 pt-4">
        <div className="flex flex-col items-center text-center">
          <div className="relative">
            <Avatar src={me.image ?? undefined} alt={me.name ?? me.username} size={84} />
            <button
              type="button"
              aria-label="Change profile photo"
              onClick={() => router.push("/profile/edit")}
              className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-bg bg-surface-2 text-ink transition-transform duration-state ease-calm hover:scale-105 active:scale-95"
            >
              <Camera size={12} strokeWidth={2} />
            </button>
          </div>
          <h1 className="mt-3 text-title font-bold tracking-tight">{me.name ?? me.username}</h1>
          <p className="mt-0.5 text-body text-ink-2">@{me.username}</p>
          {me.bio && <p className="mt-1.5 max-w-md text-body leading-snug text-ink-2">{me.bio}</p>}
        </div>

        <div className="mt-4 flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={() => setTab("posts")}
            className="flex flex-col items-center gap-0.5"
          >
            <span className="text-headline font-bold tabular-nums">{postVideos.length}</span>
            <span className="text-caption text-ink-3">Posts</span>
          </button>
          <div className="h-8 w-px bg-line" />
          <button
            type="button"
            onClick={() => router.push("/profile/followers")}
            className="flex flex-col items-center gap-0.5"
          >
            <span className="text-headline font-bold tabular-nums">{me.followerCount}</span>
            <span className="text-caption text-ink-3">Followers</span>
          </button>
          <div className="h-8 w-px bg-line" />
          <button
            type="button"
            onClick={() => setTab("liked")}
            className="flex flex-col items-center gap-0.5"
          >
            <span className="text-headline font-bold tabular-nums">{formatCount(totalLikes)}</span>
            <span className="text-caption text-ink-3">Likes</span>
          </button>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => router.push("/upload")}
            className="flex-1 rounded-rmd bg-accent py-3 text-label font-semibold text-accent-ink transition-colors duration-state ease-calm hover:opacity-90 active:scale-[0.98]"
          >
            Creator Tools
          </button>
          <button
            type="button"
            onClick={() => router.push("/profile/edit")}
            className="flex h-12 w-12 items-center justify-center rounded-rmd border border-line text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <SquarePen size={20} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Share profile"
            onClick={() =>
              share({
                title: `${me.name ?? me.username} on Getnayi`,
                url: userShareUrl(me.username),
              })
            }
            className="flex h-12 w-12 items-center justify-center rounded-rmd border border-line text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <Share2 size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTab("liked")}
            className="rounded-rmd border border-line bg-surface p-4 text-left transition-transform duration-state ease-calm active:scale-[0.98]"
          >
            <div className="mb-4 flex items-start justify-between">
              <Heart size={18} strokeWidth={1.75} className="text-like" fill="currentColor" />
              <span className="rounded-full bg-like/15 px-2 py-0.5 text-micro font-semibold text-like">
                {formatCount(totalLikes)}
              </span>
            </div>
            <p className="text-body font-bold">Liked Videos</p>
            <p className="text-caption text-ink-3">Your recent activity</p>
          </button>
          <button
            type="button"
            onClick={() => setTab("saved")}
            className="rounded-rmd border border-line bg-surface p-4 text-left transition-transform duration-state ease-calm active:scale-[0.98]"
          >
            <div className="mb-4 flex items-start justify-between">
              <Bookmark size={18} strokeWidth={1.75} className="text-ink" />
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-micro font-semibold text-ink">
                {savedVideos.length}
              </span>
            </div>
            <p className="text-body font-bold">Saved Items</p>
            <p className="text-caption text-ink-3">Curated collections</p>
          </button>
        </div>

        {me.referralCode && (
          <div className="mt-4 rounded-rmd border border-line bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-body font-bold">Invite friends</p>
                <p className="mt-0.5 text-caption text-ink-3">
                  Share your code — they get your picks, you get credit.
                </p>
              </div>
              {typeof me.referralCount === "number" && me.referralCount > 0 && (
                <span className="shrink-0 rounded-full bg-accent/15 px-2.5 py-0.5 text-micro font-semibold text-accent">
                  {me.referralCount} joined
                </span>
              )}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className="flex-1 rounded-rmd border border-line bg-surface-2 px-3 py-2.5 text-body font-semibold tracking-widest text-ink">
                {me.referralCode}
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(me.referralCode ?? "");
                    toast("Code copied");
                  } catch {
                    toast("Couldn't copy code");
                  }
                }}
                className="flex h-11 items-center rounded-rmd border border-line px-4 text-label font-semibold text-ink transition-colors duration-state ease-calm hover:bg-surface-2 active:scale-95"
              >
                Copy
              </button>
              <button
                type="button"
                onClick={() =>
                  share({
                    title: "Watch real product videos before you buy on Getnayi",
                    url: referralShareUrl(me.referralCode ?? ""),
                  })
                }
                className="flex h-11 items-center rounded-rmd bg-accent px-4 text-label font-semibold text-accent-ink transition-colors duration-state ease-calm hover:opacity-90 active:scale-95"
              >
                Share
              </button>
            </div>
          </div>
        )}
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

      <div className="mt-4 px-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-body font-bold">{tab === "posts" ? "Recent Uploads" : tab === "saved" ? "Saved Videos" : "Liked Videos"}</h2>
          {videos.length > 6 && (
            <button
              type="button"
              onClick={() => router.push(`/profile?tab=${tab}`)}
              className="text-caption font-semibold text-ink"
            >
              View All
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-0.5 px-0.5 pt-0.5">
        {videos.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => router.push(`/video/${v.id}`)}
            className="group relative aspect-[3/4] overflow-hidden bg-surface-2"
          >
            <OptimizedImage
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

          <div className="mb-5 flex items-center gap-3">
            <Avatar src={me.image ?? undefined} alt={me.name ?? me.username} size={48} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-body font-semibold">{me.name ?? me.username}</p>
              <p className="truncate text-caption text-ink-3">@{me.username}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                router.push("/profile/edit");
              }}
              className="rounded-full bg-surface-2 px-4 py-2 text-label text-ink transition-colors duration-state ease-calm hover:bg-surface-2"
            >
              Edit Profile
            </button>
          </div>

          <SettingsGroup
            title="Account"
            rows={[
              { icon: <Mail size={18} strokeWidth={1.75} />, label: "Email", value: me.email, onClick: () => { setSettingsOpen(false); router.push("/profile/edit"); } },
              { icon: <Shield size={18} strokeWidth={1.75} />, label: "Security", onClick: () => { setSettingsOpen(false); router.push("/settings/security"); } },
            ]}
          />
          <SettingsGroup
            title="Privacy & Content"
            rows={[
              { icon: <Globe size={18} strokeWidth={1.75} />, label: "Privacy", onClick: () => { setSettingsOpen(false); router.push("/settings/privacy"); } },
              { icon: <Flag size={18} strokeWidth={1.75} />, label: "Blocked accounts", onClick: () => { setSettingsOpen(false); router.push("/settings/blocked"); } },
              { icon: <Film size={18} strokeWidth={1.75} />, label: "Your videos", onClick: () => { setSettingsOpen(false); router.push("/settings/media"); } },
              { icon: <Bell size={18} strokeWidth={1.75} />, label: "Price alerts", onClick: () => { setSettingsOpen(false); router.push("/alerts"); } },
            ]}
          />
          <SettingsGroup
            title="Preferences"
            rows={[
              { icon: <Bell size={18} strokeWidth={1.75} />, label: "Notifications", onClick: () => { setSettingsOpen(false); router.push("/settings/notifications"); } },
              { icon: <Languages size={18} strokeWidth={1.75} />, label: "Language", value: "English (India)", onClick: () => { setSettingsOpen(false); router.push("/settings"); } },
            ]}
          />
          <SettingsGroup
            title="Help & Support"
            rows={[
              { icon: <FileText size={18} strokeWidth={1.75} />, label: "Legal & policies", onClick: () => { setSettingsOpen(false); router.push("/settings/legal"); } },
              { icon: <Info size={18} strokeWidth={1.75} />, label: "About Getnayi", onClick: () => { setSettingsOpen(false); router.push("/settings/legal"); } },
            ]}
          />

          <div className="mt-5 overflow-hidden rounded-rmd border border-line">
            <button
              type="button"
              onClick={() => toast("Account deletion is not available yet")}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-body font-semibold text-like transition-colors duration-state ease-calm hover:bg-surface"
            >
              <Trash2 size={18} strokeWidth={1.75} />
              Delete Account
            </button>
            <button
              type="button"
              onClick={async () => {
                const { signOut } = await import("@/lib/supabase/actions");
                await signOut();
              }}
              className="flex w-full items-center gap-3 border-t border-line px-4 py-3.5 text-left text-body text-ink transition-colors duration-state ease-calm hover:bg-surface"
            >
              <LogOut size={18} strokeWidth={1.75} />
              Sign out
            </button>
          </div>

          <p className="mt-5 text-center text-micro text-ink-3">Getnayi v1.0</p>
        </div>
      </Sheet>

    </main>
  );
}

function SettingsGroup({
  title,
  rows,
}: {
  title: string;
  rows: {
    icon: React.ReactNode;
    label: string;
    value?: string;
    onClick: () => void;
  }[];
}) {
  return (
    <div className="mb-5">
      <h3 className="mb-2 px-1 text-micro font-semibold text-ink-2">
        {title}
      </h3>
      <div className="overflow-hidden rounded-rmd border border-line">
        {rows.map((row, i) => (
          <button
            key={row.label}
            type="button"
            onClick={row.onClick}
            className={cn(
              "flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-state ease-calm hover:bg-surface",
              i < rows.length - 1 && "border-b border-line"
            )}
          >
            <span className="flex items-center gap-3 text-body text-ink">
              <span className="text-ink-3">{row.icon}</span>
              {row.label}
            </span>
            <span className="flex items-center gap-1.5">
              {row.value && <span className="max-w-[160px] truncate text-caption text-ink-3">{row.value}</span>}
              <ChevronLeft size={18} strokeWidth={1.75} className="rotate-180 text-ink-3" />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
