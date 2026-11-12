"use client";


import { useEffect, useState } from "react";
import { enqueueEvent } from "@/lib/batch-events";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ChevronLeft, Clapperboard, Grid3x3, Heart, Lock, Share2 } from "lucide-react";
import { apiCreator, apiVideo, type RawVideo } from "@/features/feed/mappers";
import type { Creator, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { optimizedImageUrl } from "@/lib/image";
import { useShare } from "@/hooks/useShare";
import { useFollow } from "@/hooks/useFollow";
import { Avatar } from "@/lib/ui/Avatar";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { VerifiedBadge } from "@/lib/ui/Badge";
import { userShareUrl } from "@/lib/share";
import { ReportButton } from "@/components/ReportButton";
import { useContent } from "@/lib/use-content";
import "@/features/profile/profile.css";

export function PublicProfilePage({
  username,
  initialUser,
  initialVideos = null,
  canUpload = false,
}: {
  username: string;
  initialUser: Creator | null;
  initialVideos?: unknown[] | null;
  /** Canonical creator capability of the VIEWER (flow state). */
  canUpload?: boolean;
}) {
  const router = useRouter();
  const goBack = useBack();
  const { entries: t } = useContent({
    "states.profile_empty_title": "No videos yet",
    "states.profile_empty_sub_upload": "Upload your first video and it will show up here.",
    "states.profile_empty_sub_follow": "Follow creators to discover product reviews.",
    "states.profile_empty_sub_check": "Check back soon.",
    "states.profile_empty_btn_upload": "Upload video",
    "states.profile_empty_btn_discover": "Discover videos",
    "states.profile_empty_btn_feed": "Back to feed",
  });
  const share = useShare();
  const [user, setUser] = useState<Creator | null | undefined>(initialUser);
  // null = the server did not resolve the grid, so the mount effect below
  // fetches it exactly as it always did.
  const initialList = Array.isArray(initialVideos) ? (initialVideos as RawVideo[]) : null;
  const [videos, setVideos] = useState<VideoPost[]>(() => (initialList ? initialList.map(apiVideo) : []));
  const [videosLoading, setVideosLoading] = useState(initialList === null);
  const { following, setFollowing, toggle, isOwn, busy } = useFollow(user?.id, {
    initial: Boolean(initialList?.[0]?.creator?.isFollowing),
  });

  // One visit per session per profile; a creator's own profile never counts.
  useEffect(() => {
    if (!user || isOwn) return;
    try {
      const key = `getnayi:pv:${user.id}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // The once-per-session view marker is a de-duplication hint; without storage we count at most one extra view.
    }
    enqueueEvent({ type: "profile_visit", targetId: user.id, at: Date.now() });
  }, [user, isOwn]);

  const initialId = initialUser?.id ?? null;

  useEffect(() => {
    // Server-rendered grid: videos, follow state and loading are already set
    // from initialVideos, so there is nothing to fetch on mount.
    if (initialList) return;
    let cancelled = false;
    const loadVideos = (creatorId: string) => {
      fetch(`/api/feed?creatorId=${creatorId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (cancelled) return;
          const list: RawVideo[] = json?.videos ?? [];
          setVideos(list.map(apiVideo));
          const feedFollowing = list[0]?.creator?.isFollowing;
          if (typeof feedFollowing === "boolean") setFollowing(feedFollowing);
          setVideosLoading(false);
        })
        .catch(() => {
          if (!cancelled) setVideosLoading(false);
        });
    };

    if (initialId) {
      loadVideos(initialId);
    } else {
      fetch(`/api/users/by-username/${encodeURIComponent(username)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (cancelled || !json?.user) {
            if (!cancelled) {
              setVideos([]);
              setVideosLoading(false);
            }
            return;
          }
          const mapped = apiCreator(json.user);
          setUser(mapped);
          setFollowing(!!json.user.isFollowing);
          loadVideos(mapped.id);
        })
        .catch(() => {
          if (!cancelled) setVideosLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [username, setFollowing, initialId, initialList]);

  if (user === undefined) {
    return (
      <main className="pf-public-root">
        <div className="pf-public-skel" aria-label="Loading profile">
          <div className="pf-public-skelRow" aria-hidden>
            <div className="pf-public-skelAvatar" />
            <div className="pf-public-skelLines">
              <div className="pf-public-skelLine" style={{ width: "45%" }} />
              <div className="pf-public-skelLine" style={{ width: "30%" }} />
              <div className="pf-public-skelLine" style={{ width: "60%" }} />
            </div>
          </div>
          <div className="pf-public-skelGrid" aria-hidden>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="pf-public-skelTile" />
            ))}
          </div>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="pf-public-root">
        <div className="pf-public-center">
          <p className="pf-public-centerTitle">User not found</p>
          <button type="button" onClick={() => router.push("/feed")} className="pf-public-centerBtn">
            Go to feed
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="pf-public-root">
      <div className="pf-topbar">
        <div className="pf-topbar-left">
          <button type="button" aria-label="Back" onClick={goBack} className="pf-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <span className="pf-topbar-title">{user.displayName}</span>
        </div>
        <div className="pf-topbar-right">
          <button
            type="button"
            aria-label="Share profile"
            onClick={() => share({ title: `${user.displayName} on Getnayi`, url: userShareUrl(user.username) })}
            className="pf-shareBtn"
          >
            <Share2 size={18} strokeWidth={1.75} />
          </button>
          {!isOwn && (
            <ReportButton
              target={{ id: user.id, type: "profile", title: user.displayName }}
            />
          )}
        </div>
      </div>

      <div className="pf-public-shell">
        <div className="pf-public-head">
          <span className="pf-public-avatarRing">
            <Avatar src={user.avatarUrl} alt={user.displayName} size={80} />
          </span>
          <div className="pf-public-headText">
            <div className="pf-public-nameRow">
              <h1 className="pf-public-name">{user.displayName}</h1>
              {user.verified && <VerifiedBadge size={15} />}
            </div>
            <p className="pf-public-handle">@{user.username}</p>
            {user.bio && <p className="pf-public-bio">{user.bio}</p>}
          </div>
        </div>

        <div className="pf-public-stats">
          <div className="pf-public-stat">
            <strong>{user.postCount ?? videos.length}</strong>
            <span>Videos</span>
          </div>
          <div className="pf-public-stat">
            <strong>{formatCount(Number(user.followers) || 0)}</strong>
            <span>Followers</span>
          </div>
          <div className="pf-public-stat">
            <strong>{formatCount(Number(user.following) || 0)}</strong>
            <span>Following</span>
          </div>
        </div>

        {!isOwn && (
          <button
            type="button"
            onClick={() => toggle(user.displayName)}
            aria-pressed={following}
            disabled={busy}
            className={following ? "pf-public-cta pf-public-cta--following" : "pf-public-cta pf-public-cta--follow"}
          >
            {following ? "Following" : "Follow"}
          </button>
        )}
        {!isOwn && user.isPrivateAccount && !following && (
          <p className="pf-public-privateNote" role="status">
            <Lock size={14} strokeWidth={2} aria-hidden />
            This account is private  -  follow to see their profile and videos.
          </p>
        )}
      </div>

      <div className="pf-public-tabs">
        <Grid3x3 size={15} strokeWidth={1.75} style={{ color: "var(--pf-ink2)" }} aria-hidden />
        <span className="pf-public-tabsLabel">Videos{(user.postCount ?? videos.length) > 0 ? ` · ${user.postCount ?? videos.length}` : ""}</span>
      </div>

      {videosLoading ? (
        <div className="pf-public-skel" aria-label="Loading videos">
          <div className="pf-public-skelGrid" aria-hidden>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="pf-public-skelTile" />
            ))}
          </div>
        </div>
      ) : (
        <div className="pf-public-grid">
          {videos.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => router.push(`/feed?v=${v.id}`)}
              className="pf-public-tile"
              aria-label={`Open video: ${v.caption || v.product?.title || "untitled"}`}
            >
              <OptimizedImage src={optimizedImageUrl(v.posterUrl, { width: 320 })} alt="" width={320} />
              <span className="pf-public-tileScrim">
                <Heart size={11} strokeWidth={2} fill="currentColor" style={{ color: "var(--pf-like)" }} />
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatCount(v.likes)}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {!videosLoading && videos.length === 0 && (
        <div className="pf-public-center">
          <Clapperboard size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="pf-public-centerTitle">{t["states.profile_empty_title"]}</p>
          <p className="pf-public-centerSub">
            {isOwn
              ? canUpload
                ? t["states.profile_empty_sub_upload"]
                : t["states.profile_empty_sub_follow"]
              : t["states.profile_empty_sub_check"]}
          </p>
          <button
            type="button"
            className="pf-public-centerBtn"
            onClick={() => {
              // Only an owner the upload route would admit gets the upload
              // action; everyone else is pointed at content, never at a
              // redirect to /become-creator.
              if (isOwn && canUpload) router.push("/upload");
              else router.push(isOwn ? "/discover" : "/feed");
            }}
          >
            {isOwn && canUpload ? t["states.profile_empty_btn_upload"] : isOwn ? t["states.profile_empty_btn_discover"] : t["states.profile_empty_btn_feed"]}
          </button>
        </div>
      )}

    </main>
  );
}
