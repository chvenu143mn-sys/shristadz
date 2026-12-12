"use client";
import { BadgeCheck } from "lucide-react";
import { Avatar } from "@/lib/ui/Avatar";
import { formatCount } from "@/utils/format";
import { PROFILE_TABS, type ProfileMe, type TabId } from "../types";

type ProfileHeaderProps = {
  me: ProfileMe;
  displayName: string;
  handle: string;
  bio: string | null;
  counts: { posts: number; liked: number; saved: number };
  onStatSelect?: (tab: TabId) => void;
  children?: React.ReactNode;
};

export function ProfileHeader({
  me,
  displayName,
  handle,
  bio,
  counts,
  onStatSelect,
  children,
}: ProfileHeaderProps) {
  const verified = !!me?.isVerified;
  const stats: Array<{ id: TabId; value: number; label: string }> = PROFILE_TABS.map((t) => ({
    id: t.id,
    value: counts[t.id],
    label: t.label,
  }));
  return (
    <section className="pf-head">
      <div className="pf-id">
        <Avatar src={me?.image ?? undefined} alt={displayName} size={88} />
        <div className="pf-id__b">
          <h1 className="pf-name">
            <span className="pf-name__text">{displayName}</span>
            {verified && (
              <span className="pf-verified" title="Verified">
                <BadgeCheck aria-hidden />
                <span className="sr-only">Verified</span>
              </span>
            )}
          </h1>
          <p className="pf-handle">{handle}</p>
        </div>
      </div>

      {bio && <p className="pf-bio">{bio}</p>}

      <div className="pf-stripe">
        {stats.map((s) =>
          onStatSelect ? (
            <button
              key={s.id}
              type="button"
              className="pf-stat"
              onClick={() => onStatSelect(s.id)}
              aria-label={`Show ${s.label.toLowerCase()}`}
            >
              <b>{formatCount(s.value)}</b>
              <span>{s.label}</span>
            </button>
          ) : (
            <div key={s.id} className="pf-stat">
              <b>{formatCount(s.value)}</b>
              <span>{s.label}</span>
            </div>
          )
        )}
      </div>

      {children}
    </section>
  );
}
