"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { ProfileHeader } from "./parts/ProfileHeader";
import { ProfileTabs } from "./parts/ProfileTabs";
import { ProfileGrid } from "./parts/ProfileGrid";
import { ProfileSettingsSheet } from "./parts/ProfileSettingsSheet";
import type { TabId } from "./types";
import "../profile.css";

export type { TabId };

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

  const navigateFromSheet = (path: string) => {
    setSettingsOpen(false);
    router.push(path);
  };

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
        <ProfileHeader me={me} displayName={displayName} handle={handle} bio={bio} counts={counts} />

        <ProfileTabs tab={tab} onSelect={setTab} />

        <ProfileGrid
          activeVideos={activeVideos}
          tab={tab}
          onOpenVideo={(id) => router.push(`/video/${id}`)}
        />
      </div>

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <ProfileSettingsSheet
          me={me}
          displayName={displayName}
          handle={handle}
          onEditProfile={() => {
            setSettingsOpen(false);
            router.push("/profile/edit");
          }}
          onOpen={navigateFromSheet}
          onDeleteAccount={() => toast("Account deletion is not available yet")}
        />
      </Sheet>
    </div>
  );
}
