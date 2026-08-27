"use client";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Heart,
  ChevronLeft,
  Mail,
  Shield,
  Globe,
  Flag,
  Film,
  Bell,
  Languages,
  FileText,
  Info,
  Trash2,
  LogOut,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { Sheet } from "@/components/ui/Sheet";
import { formatCount } from "@/utils/format";
import { useToast } from "@/components/ui/Toast";
import "./profile.css";

type TabId = "posts" | "liked" | "saved";

export function ProfileNext({ me, postVideos, likedVideos, savedVideos }: any) {
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = useState<TabId>("posts");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const displayName = me?.name || me?.username || "ghost";
  const handle = me?.username ? `@${me.username}` : "@ghost";
  const bio: string | null = me?.bio ?? null;
  const counts = {
    posts: postVideos?.length ?? 0,
    liked: likedVideos?.length ?? 0,
    saved: savedVideos?.length ?? 0,
  };
  const activeVideos =
    tab === "posts" ? postVideos ?? [] : tab === "liked" ? likedVideos ?? [] : savedVideos ?? [];

  return (
    <div className="pf-root">
      <header className="pf-topbar">
        <span className="pf-topbar-title">Profile</span>
        <button
          type="button"
          aria-label="Settings"
          onClick={() => setSettingsOpen(true)}
          className="pf-backbtn"
        >
          <span style={{ fontSize: 16, lineHeight: 1, color: "var(--pf-ink)" }}>⋯</span>
        </button>
      </header>

      <div className="pf-shell">
        <div className="pf-identity">
          <div className="pf-avatar" aria-hidden>
            {me?.image ? (
              <img src={me.image} alt={displayName} />
            ) : (
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--pf-ink)" }}>
                {displayName.slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>
          <div className="pf-identityText">
            <div className="pf-name">{displayName}</div>
            <div className="pf-handle">{handle}</div>
            <div className="pf-meta">
              <span className="pf-metaItem">
                <span className="pf-metaNum">{counts.posts}</span>
                <span className="pf-metaLabel">posts</span>
              </span>
              <span className="pf-metaDot" aria-hidden />
              <span className="pf-metaItem">
                <span className="pf-metaNum">{counts.liked}</span>
                <span className="pf-metaLabel">liked</span>
              </span>
              <span className="pf-metaDot" aria-hidden />
              <span className="pf-metaItem">
                <span className="pf-metaNum">{counts.saved}</span>
                <span className="pf-metaLabel">saved</span>
              </span>
            </div>
          </div>
        </div>

        {bio && <p className="pf-bio">{bio}</p>}

        <nav className="pf-tabs" aria-label="Profile sections">
          <button
            type="button"
            onClick={() => setTab("posts")}
            className={tab === "posts" ? "pf-tab active" : "pf-tab"}
            aria-selected={tab === "posts"}
          >
            Posts
            {tab === "posts" && <span className="pf-tabIndicator" />}
          </button>
          <button
            type="button"
            onClick={() => setTab("liked")}
            className={tab === "liked" ? "pf-tab active" : "pf-tab"}
            aria-selected={tab === "liked"}
          >
            Liked
            {tab === "liked" && <span className="pf-tabIndicator" />}
          </button>
          <button
            type="button"
            onClick={() => setTab("saved")}
            className={tab === "saved" ? "pf-tab active" : "pf-tab"}
            aria-selected={tab === "saved"}
          >
            Saved
            {tab === "saved" && <span className="pf-tabIndicator" />}
          </button>
        </nav>

        {activeVideos.length > 0 ? (
          <div className="pf-grid">
            {activeVideos.map((v: any) => (
              <button key={v.id} type="button" className="pf-card" aria-label="Open video" onClick={() => router.push(`/video/${v.id}`)}>
                <OptimizedImage
                  src={v.posterUrl || v.thumbnailUrl}
                  alt=""
                  width={240}
                  height={320}
                  className="h-full w-full object-cover"
                />
                {typeof v.likes === "number" && v.likes > 0 && (
                  <span className="pf-cardScrim">
                    <Heart size={10} strokeWidth={2} fill="currentColor" style={{ color: "#fff" }} />
                    {formatCount(v.likes)}
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="pf-empty">
            <DiscoveryPath size={120} variant="profile" />
            <p className="pf-emptyTitle">Nothing here yet</p>
            <p className="pf-emptySub">
              {tab === "posts"
                ? "Videos you post will show up here."
                : tab === "liked"
                  ? "Videos you like will show up here."
                  : "Videos you save will show up here."}
            </p>
          </div>
        )}
      </div>

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <div className="pf-main-sheet">
          <h2 className="pf-main-sheetTitle">Settings</h2>

          <div className="pf-main-sheetProfile">
            <Avatar src={me?.image ?? undefined} alt={displayName} size={48} />
            <div className="pf-main-sheetProfileBody">
              <p className="pf-main-sheetProfileName">{displayName}</p>
              <p className="pf-main-sheetProfileHandle">{handle}</p>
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
                value: me?.email ?? "",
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
    </div>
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
