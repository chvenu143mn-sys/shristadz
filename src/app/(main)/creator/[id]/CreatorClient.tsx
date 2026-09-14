"use client";


import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { Share2, Grid3x3, ArrowUpRight, Heart, User } from "lucide-react";
import type { Creator, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { useShare } from "@/hooks/useShare";
import { useFollow } from "@/hooks/useFollow";
import { userShareUrl } from "@/lib/share";
import { useToast } from "@/components/ui/Toast";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { openExternalUrl } from "@/lib/external-link";
import "@/features/creator/creator.css";

export type EarningsSummary = {
  totalClicks: number;
  totalProductOpens: number;
  totalViews: number;
  earningsPaise: number;
  paidPaise: number;
  isCreator100: boolean;
};

function mapEarnings(raw: any): EarningsSummary {
  return {
    totalClicks: Number(raw?.totalClicks ?? 0),
    totalProductOpens: Number(raw?.totalProductOpens ?? 0),
    totalViews: Number(raw?.totalViews ?? 0),
    earningsPaise: Number(raw?.earningsPaise ?? 0),
    paidPaise: Number(raw?.paidPaise ?? 0),
    isCreator100: !!raw?.isCreator100,
  };
}

function formatRupees(paise: number) {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export default function CreatorProfilePage({
  creator,
  videos,
  earnings,
  viewerId,
  initialFollowing,
}: {
  creator: Creator | null;
  videos: VideoPost[];
  earnings: EarningsSummary | null;
  viewerId: string | null;
  initialFollowing: boolean;
}) {
  const router = useRouter();
  const goBack = useBack();
  const share = useShare();
  const { toast } = useToast();
  const { following, toggle, isOwn, busy } = useFollow(creator?.id, {
    initial: initialFollowing,
    viewerId,
  });

  if (!creator) {
    return (
      <div className="cr-root">
        <div className="cr-notfound">
          <p className="cr-notfound-title">Creator not found</p>
          <button type="button" onClick={goBack} className="cr-notfound-btn">
            Go back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="cr-root">
      <header className="cr-topbar">
        <div className="cr-topbar-left">
          <button type="button" onClick={goBack} className="cr-backbtn" aria-label="Back">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <span className="cr-topbar-title">{creator.displayName}</span>
        </div>
        <button
          type="button"
          aria-label="Share"
          onClick={() => share({ title: `${creator.displayName} on Getnayi`, url: userShareUrl(creator.username) })}
          className="cr-iconbtn"
        >
          <Share2 size={18} strokeWidth={1.75} />
        </button>
      </header>

      <div className="cr-header">
        {creator.avatarUrl ? (
          <Avatar src={creator.avatarUrl} alt={creator.displayName} size={80} />
        ) : (
          <span className="cr-avatar-fallback">{creator.displayName.slice(0, 1).toUpperCase()}</span>
        )}
        <div className="cr-head-main">
          <span className="cr-name">
            {creator.displayName}
            {creator.verified && <VerifiedBadge size={15} />}
          </span>
          <span className="cr-username">@{creator.username}</span>
          <p className="cr-bio">{creator.bio}</p>
        </div>
      </div>

      <div className="cr-stats">
        <div className="cr-stat">
          <strong>{videos.length}</strong>
          <span>Posts</span>
        </div>
        <div className="cr-stat">
          <strong>{creator.followers}</strong>
          <span>Followers</span>
        </div>
        <div className="cr-stat">
          <strong>{creator.following}</strong>
          <span>Following</span>
        </div>
      </div>

      {earnings && (
        <div className="cr-impact">
          <div className="cr-impact-head">
            <span className="cr-impact-title">Your impact</span>
            {earnings.isCreator100 && <span className="cr-badge-creator100">Creator 100</span>}
          </div>
          <div className="cr-impact-grid">
            <div>
              <strong>{formatCount(earnings.totalViews)}</strong>
              <span>Views</span>
            </div>
            <div>
              <strong>{formatCount(earnings.totalClicks)}</strong>
              <span>Store clicks</span>
            </div>
            <div>
              <strong>{formatRupees(earnings.earningsPaise)}</strong>
              <span>Earned</span>
            </div>
          </div>
          {earnings.paidPaise > 0 && (
            <p className="cr-impact-foot">
              <strong>{formatRupees(earnings.paidPaise)}</strong> paid out so far
            </p>
          )}
        </div>
      )}

      {!isOwn && (
        <button
          type="button"
          onClick={() => toggle(creator.displayName)}
          aria-pressed={following}
          disabled={busy}
          className={`cr-btn-follow ${following ? "cr-btn-follow--following" : "cr-btn-follow--primary"}`}
        >
          {following ? "Following" : "Follow"}
        </button>
      )}

      {creator.socialLinks.length > 0 && (
        <div className="cr-socials">
          {creator.socialLinks.map((link) => (
            <button
              key={link.label}
              type="button"
              onClick={() => {
                openExternalUrl(link.url);
                toast(`Opening ${link.label}`);
              }}
              className="cr-social-link"
            >
              {link.label}
              <ArrowUpRight size={14} strokeWidth={1.75} />
            </button>
          ))}
        </div>
      )}

      <div className="cr-tabbar">
        <Grid3x3 size={15} strokeWidth={1.75} style={{ color: "rgba(255,255,255,.48)" }} />
        <span style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,.72)" }}>Videos</span>
      </div>

      <div className="cr-grid">
        {videos.map((v) => (
          <button key={v.id} type="button" onClick={() => router.push(`/feed?v=${v.id}`)} className="cr-tile">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.posterUrl} alt="" />
            <span className="cr-tile-scrim">
              <Heart size={10} strokeWidth={2} fill="currentColor" className="cr-like" />
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatCount(v.likes)}</span>
            </span>
          </button>
        ))}
      </div>

      {videos.length === 0 && (
        <div className="cr-empty">
          <div style={{width:50,height:50,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><User size={23} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          <p className="cr-empty-title">No videos yet</p>
          <p className="cr-empty-sub">Check back soon.</p>
        </div>
      )}
    </div>
  );
}
