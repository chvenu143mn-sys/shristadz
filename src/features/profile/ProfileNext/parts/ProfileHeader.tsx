"use client";
import { Avatar } from "@/components/ui/Avatar";
import type { TabId } from "../types";

type ProfileHeaderProps = {
  me: any;
  displayName: string;
  handle: string;
  bio: string | null;
  counts: { posts: number; liked: number; saved: number };
};

export function ProfileHeader({ me, displayName, handle, bio, counts }: ProfileHeaderProps) {
  return (
    <>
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
    </>
  );
}
