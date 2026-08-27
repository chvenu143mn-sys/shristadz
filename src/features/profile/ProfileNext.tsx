"use client";
import { useState } from "react";
import { Heart } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { formatCount } from "@/utils/format";
import "./profile.css";

type TabId = "posts" | "liked" | "saved";

export function ProfileNext({ me, postVideos, likedVideos, savedVideos }: any) {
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
        <span className="pf-topbar-title">Profile</span>
        <button type="button" aria-label="More" className="pf-backbtn">
          <span style={{ fontSize: 16, lineHeight: 1, color: "var(--pf-ink2)" }}>⋯</span>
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
              <button key={v.id} type="button" className="pf-card" aria-label="Open video">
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
    </div>
  );
}
