"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, Settings2 } from "lucide-react";
import { ProfileHeader } from "./parts/ProfileHeader";
import { ProfileCompletionCard } from "./parts/ProfileCompletionCard";
import { ProfileTabs } from "./parts/ProfileTabs";
import { ProfileGrid } from "./parts/ProfileGrid";
import type { ProfileMe, TabId } from "./types";
import type { VideoPost } from "@/types";
import "../profile.css";

export type { TabId };

export type ProfileNextProps = {
  me: ProfileMe;
  postVideos: VideoPost[];
  likedVideos: VideoPost[];
  savedVideos: VideoPost[];
  /** Canonical creator capability. Gates every upload/analytics affordance. */
  canUpload: boolean;
};

export function ProfileNext({ me, postVideos, likedVideos, savedVideos, canUpload }: ProfileNextProps) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("posts");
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
        <h1 className="pf-topbar-title">Profile</h1>
        <div className="pf-topbar-right">
          {/* Video analytics is a creator surface: it opens /settings/media,
              which a non-creator cannot use and cannot see in Settings. */}
          {canUpload ? (
            <button
              type="button"
              aria-label="Video analytics"
              title="Video analytics"
              onClick={() => router.push("/settings/media")}
              className="pf-iconbtn"
            >
              <BarChart3 size={21} strokeWidth={1.9} />
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Settings"
            onClick={() => router.push("/settings")}
            className="pf-iconbtn"
          >
            <Settings2 size={21} strokeWidth={1.9} />
          </button>
        </div>
      </header>

      <div className="pf-shell">
        <ProfileHeader me={me} displayName={displayName} handle={handle} bio={bio} counts={counts} onStatSelect={setTab}>
          <div className="pf-actions">
            <button type="button" className="pf-cta pf-actions__main" onClick={() => router.push("/profile/edit")}>
              Edit profile
            </button>
            <button type="button" className="pf-cta" onClick={() => router.push("/saved")}>
              Saved
            </button>
          </div>
        </ProfileHeader>

        <ProfileCompletionCard
          hasAvatar={!!me?.image}
          hasName={!!me?.name}
          hasBio={!!bio}
          hasPost={(postVideos?.length ?? 0) > 0}
          canUpload={canUpload}
        />

        <ProfileTabs tab={tab} onSelect={setTab} />

        <ProfileGrid
          activeVideos={activeVideos}
          tab={tab}
          onOpenVideo={(id) => router.push(`/video/${id}`)}
          canUpload={canUpload}
        />

        <p className="pf-foot">
          Posts are reviews. Tap one to reach the product, with your notes attached.
        </p>
      </div>
    </div>
  );
}
