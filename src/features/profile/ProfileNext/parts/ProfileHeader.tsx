"use client";
import { Avatar } from "@/lib/ui/Avatar";
import { VerifiedBadge } from "@/lib/ui/Badge";
import type { ProfileMe, TabId } from "../types";

type ProfileHeaderProps = {
  me: ProfileMe;
  displayName: string;
  handle: string;
  bio: string | null;
  counts: { posts: number; liked: number; saved: number };
  onStatSelect?: (tab: TabId) => void;
};

export function ProfileHeader({ me, displayName, handle, bio, counts, onStatSelect }: ProfileHeaderProps) {
  const verified = !!(me?.isVerified ?? me?.verified);
  const stats: Array<{ id: TabId; value: number; label: string }> = [
    { id: "posts", value: counts.posts, label: "Posts" },
    { id: "liked", value: counts.liked, label: "Liked" },
    { id: "saved", value: counts.saved, label: "Saved" },
  ];
  return (
    <>
      <div className="pf-identity">
        <div className="pf-avatar" aria-hidden>
          {me?.image ? (
            <img loading="lazy" decoding="async" src={me.image} alt={displayName} />
          ) : (
            <span>{displayName.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <div className="pf-identityText">
          <div className="pf-nameRow">
            <div className="pf-name">{displayName}</div>
            {verified && <VerifiedBadge size={15} />}
          </div>
          <div className="pf-handle">{handle}</div>
          <div className="pf-meta">
            {stats.map((s) =>
              onStatSelect ? (
                <button
                  key={s.id}
                  type="button"
                  className="pf-metaItem"
                  onClick={() => onStatSelect(s.id)}
                  aria-label={`Show ${s.label.toLowerCase()}`}
                >
                  <span className="pf-metaNum">{s.value}</span>
                  <span className="pf-metaLabel">{s.label}</span>
                </button>
              ) : (
                <span key={s.id} className="pf-metaItem">
                  <span className="pf-metaNum">{s.value}</span>
                  <span className="pf-metaLabel">{s.label}</span>
                </span>
              )
            )}
          </div>
        </div>
      </div>

      {bio && <p className="pf-bio">{bio}</p>}
    </>
  );
}
