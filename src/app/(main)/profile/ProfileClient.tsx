"use client";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Settings,
  Grid3x3,
  Bookmark,
  Heart,
  Share2,
  Camera,
  SquarePen,
  Mail,
  Shield,
  Languages,
  Film,
  Globe,
  Bell,
  Flag,
  FileText,
  Info,
  Trash2,
  LogOut,
  ChevronLeft,
} from "lucide-react";
import type { VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { useShare } from "@/hooks";
import { useToast } from "@/components/ui/Toast";
import { Avatar } from "@/components/ui/Avatar";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { Sheet } from "@/components/ui/Sheet";
import { referralShareUrl, userShareUrl } from "@/lib/share";
import "@/features/profile/profile.css";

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
    <main className="pf-main-root">
      <header className="pf-topbar">
        <div className="pf-topbar-left">
          <h1 className="pf-topbar-title">Profile</h1>
        </div>
        <div className="pf-topbar-right">
          <button
            type="button"
            aria-label="Settings"
            onClick={() => setSettingsOpen(true)}
            className="pf-backbtn"
          >
            <Settings size={19} strokeWidth={1.75} />
          </button>
        </div>
      </header>

      <div className="pf-main-shell">
        <div className="pf-main-avatarSection">
          <div className="pf-main-avatarWrap">
            <Avatar src={me.image ?? undefined} alt={me.name ?? me.username} size={84} />
            <button
              type="button"
              aria-label="Change profile photo"
              onClick={() => router.push("/profile/edit")}
              className="pf-main-avatarBadge"
            >
              <Camera size={12} strokeWidth={2} />
            </button>
          </div>
          <h2 className="pf-main-name">{me.name ?? me.username}</h2>
          <p className="pf-main-handle">@{me.username}</p>
          {me.bio && <p className="pf-main-bio">{me.bio}</p>}
        </div>

        <div className="pf-main-stats">
          <button type="button" onClick={() => setTab("posts")} className="pf-main-stat">
            <span className="pf-main-statStrong">{postVideos.length}</span>
            <span className="pf-main-statLabel">Posts</span>
          </button>
          <div className="pf-main-statDivider" aria-hidden />
          <button type="button" onClick={() => router.push("/profile/followers")} className="pf-main-stat">
            <span className="pf-main-statStrong">{me.followerCount}</span>
            <span className="pf-main-statLabel">Followers</span>
          </button>
          <div className="pf-main-statDivider" aria-hidden />
          <button type="button" onClick={() => setTab("liked")} className="pf-main-stat">
            <span className="pf-main-statStrong">{formatCount(totalLikes)}</span>
            <span className="pf-main-statLabel">Likes</span>
          </button>
        </div>

        <div className="pf-main-ctaRow">
          <button type="button" onClick={() => router.push("/upload")} className="pf-main-cta">
            Creator Tools
          </button>
          <button
            type="button"
            aria-label="Edit profile"
            onClick={() => router.push("/profile/edit")}
            className="pf-main-ctaIcon"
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
            className="pf-main-ctaIcon"
          >
            <Share2 size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="pf-main-cards">
          <button type="button" onClick={() => setTab("liked")} className="pf-main-card">
            <div className="pf-main-cardTop">
              <Heart size={18} strokeWidth={1.75} style={{ color: "var(--pf-like)" }} fill="currentColor" />
              <span className="pf-main-cardBadge pf-main-cardBadge--like">{formatCount(totalLikes)}</span>
            </div>
            <p className="pf-main-cardTitle">Liked Videos</p>
            <p className="pf-main-cardSub">Your recent activity</p>
          </button>
          <button type="button" onClick={() => setTab("saved")} className="pf-main-card">
            <div className="pf-main-cardTop">
              <Bookmark size={18} strokeWidth={1.75} style={{ color: "var(--pf-ink)" }} />
              <span className="pf-main-cardBadge pf-main-cardBadge--saved">{savedVideos.length}</span>
            </div>
            <p className="pf-main-cardTitle">Saved Items</p>
            <p className="pf-main-cardSub">Curated collections</p>
          </button>
        </div>

        {me.referralCode && (
          <div className="pf-main-referral">
            <div className="pf-main-referralHead">
              <div>
                <p className="pf-main-referralTitle">Invite friends</p>
                <p className="pf-main-referralSub">Share your code — they get your picks, you get credit.</p>
              </div>
              {typeof me.referralCount === "number" && me.referralCount > 0 && (
                <span className="pf-main-referralBadge">{me.referralCount} joined</span>
              )}
            </div>
            <div className="pf-main-referralRow">
              <span className="pf-main-referralCode">{me.referralCode}</span>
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
                className="pf-main-referralBtn"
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
                className="pf-main-referralShare"
              >
                Share
              </button>
            </div>
          </div>
        )}
      </div>

      <nav className="pf-main-tabs" aria-label="Profile tabs">
        {tabs.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-current={active ? "page" : undefined}
              className={active ? "pf-main-tab pf-main-tab--active" : "pf-main-tab"}
            >
              <Icon size={16} strokeWidth={active ? 2 : 1.75} />
              {label}
              {active && <span className="pf-main-tabIndicator" />}
            </button>
          );
        })}
      </nav>

      <div className="pf-main-sectionHead">
        <h2 className="pf-main-sectionTitle">
          {tab === "posts" ? "Recent Uploads" : tab === "saved" ? "Saved Videos" : "Liked Videos"}
        </h2>
        {videos.length > 6 && (
          <button type="button" onClick={() => router.push(`/profile?tab=${tab}`)} className="pf-main-viewAll">
            View All
          </button>
        )}
      </div>

      <div className="pf-main-grid">
        {videos.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => router.push(`/video/${v.id}`)}
            className="pf-main-tile"
          >
            <OptimizedImage src={v.posterUrl} alt="" />
            <div className="pf-main-tileScrim">
              <Heart size={10} strokeWidth={2} fill="currentColor" className="pf-main-like" />
              <span>{formatCount(v.likes)}</span>
            </div>
          </button>
        ))}
      </div>

      {videos.length === 0 && (
        <div className="pf-main-empty">
          <DiscoveryPath size={120} variant="profile" />
          <p className="pf-main-emptyTitle">Nothing here yet</p>
          <p className="pf-main-emptySub">{emptyHints[tab]}</p>
        </div>
      )}

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <div className="pf-main-sheet">
          <h2 className="pf-main-sheetTitle">Settings</h2>

          <div className="pf-main-sheetProfile">
            <Avatar src={me.image ?? undefined} alt={me.name ?? me.username} size={48} />
            <div className="pf-main-sheetProfileBody">
              <p className="pf-main-sheetProfileName">{me.name ?? me.username}</p>
              <p className="pf-main-sheetProfileHandle">@{me.username}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                router.push("/profile/edit");
              }}
              className="pf-main-sheetEditBtn"
            >
              Edit Profile
            </button>
          </div>

          <SettingsGroup
            title="Account"
            rows={[
              {
                icon: <Mail size={18} strokeWidth={1.75} />,
                label: "Email",
                value: me.email,
                onClick: () => {
                  setSettingsOpen(false);
                  router.push("/profile/edit");
                },
              },
              {
                icon: <Shield size={18} strokeWidth={1.75} />,
                label: "Security",
                onClick: () => {
                  setSettingsOpen(false);
                  router.push("/settings/security");
                },
              },
            ]}
          />
          <SettingsGroup
            title="Privacy & Content"
            rows={[
              {
                icon: <Globe size={18} strokeWidth={1.75} />,
                label: "Privacy",
                onClick: () => {
                  setSettingsOpen(false);
                  router.push("/settings/privacy");
                },
              },
              {
                icon: <Flag size={18} strokeWidth={1.75} />,
                label: "Blocked accounts",
                onClick: () => {
                  setSettingsOpen(false);
                  router.push("/settings/blocked");
                },
              },
              {
                icon: <Film size={18} strokeWidth={1.75} />,
                label: "Your videos",
                onClick: () => {
                  setSettingsOpen(false);
                  router.push("/settings/media");
                },
              },
              {
                icon: <Bell size={18} strokeWidth={1.75} />,
                label: "Price alerts",
                onClick: () => {
                  setSettingsOpen(false);
                  router.push("/alerts");
                },
              },
            ]}
          />
          <SettingsGroup
            title="Preferences"
            rows={[
              {
                icon: <Bell size={18} strokeWidth={1.75} />,
                label: "Notifications",
                onClick: () => {
                  setSettingsOpen(false);
                  router.push("/settings/notifications");
                },
              },
              {
                icon: <Languages size={18} strokeWidth={1.75} />,
                label: "Language",
                value: "English (India)",
                onClick: () => {
                  setSettingsOpen(false);
                  router.push("/settings");
                },
              },
            ]}
          />
          <SettingsGroup
            title="Help & Support"
            rows={[
              {
                icon: <FileText size={18} strokeWidth={1.75} />,
                label: "Legal & policies",
                onClick: () => {
                  setSettingsOpen(false);
                  router.push("/settings/legal");
                },
              },
              {
                icon: <Info size={18} strokeWidth={1.75} />,
                label: "About Getnayi",
                onClick: () => {
                  setSettingsOpen(false);
                  router.push("/settings/legal");
                },
              },
            ]}
          />

          <div className="pf-main-sheetActions">
            <button
              type="button"
              onClick={() => toast("Account deletion is not available yet")}
              className="pf-main-actionDanger"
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
              className="pf-main-actionOut"
            >
              <LogOut size={18} strokeWidth={1.75} />
              Sign out
            </button>
          </div>

          <p className="pf-main-footnote">Getnayi v1.0</p>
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
    <div className="pf-main-group">
      <h3 className="pf-main-groupTitle">{title}</h3>
      <div className="pf-main-groupBox">
        {rows.map((row) => (
          <button key={row.label} type="button" onClick={row.onClick} className="pf-main-row">
            <span className="pf-main-rowLeft">
              <span className="pf-main-rowIcon">{row.icon}</span>
              {row.label}
            </span>
            <span className="pf-main-rowRight">
              {row.value && <span className="pf-main-rowValue">{row.value}</span>}
              <span className="pf-main-rowChevron">
                <ChevronLeft size={18} strokeWidth={1.75} style={{ transform: "rotate(180deg)" }} />
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
