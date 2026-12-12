"use client";


import { useEffect, useState } from "react";
import { enqueueEvent } from "@/lib/batch-events";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ArrowLeft, BadgeCheck, Clapperboard, Grid3x3, Lock, Share2, UserX } from "lucide-react";
import { apiCreator, apiVideo, type RawVideo } from "@/features/feed/mappers";
import type { Creator, VideoPost } from "@/types";
import { formatCount, formatPrice } from "@/utils/format";
import { optimizedImageUrl } from "@/lib/image";
import { useShare } from "@/hooks/useShare";
import { useFollow } from "@/hooks/useFollow";
import { Avatar } from "@/lib/ui/Avatar";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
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
        <div className="pf-empty">
          <span className="pf-emptyIcon" aria-hidden>
            <UserX size={24} strokeWidth={1.75} />
          </span>
          <p className="pf-emptyTitle">User not found</p>
          <button type="button" onClick={() => router.push("/feed")} className="pf-emptyCta">
            Go to feed
          </button>
        </div>
      </main>
    );
  }

  const postCount = user.postCount ?? videos.length;

  return (
    <main className="pf-public-root">
      <div className="pf-topbar">
        <div className="pf-topbar-left">
          <button type="button" aria-label="Back" onClick={goBack} className="pf-backbtn">
            <ArrowLeft size={22} strokeWidth={2} />
          </button>
          <span className="pf-topbar-title">{user.displayName}</span>
        </div>
        <div className="pf-topbar-right">
          <button
            type="button"
            aria-label="Share profile"
            onClick={() => share({ title: `${user.displayName} on Getnayi`, url: userShareUrl(user.username) })}
            className="pf-iconbtn"
          >
            <Share2 size={21} strokeWidth={1.9} />
          </button>
          {!isOwn && (
            <ReportButton
              target={{ id: user.id, type: "profile", title: user.displayName }}
            />
          )}
        </div>
      </div>

      <div className="pf-public-shell">
        <section className="pf-head">
          <div className="pf-head__top">
            <Avatar src={user.avatarUrl} alt={user.displayName} size={88} />
            <div className="pf-stats">
              <div>
                <b>{formatCount(Number(user.followers) || 0)}</b>
                <span>followers</span>
              </div>
              <div>
                <b>{formatCount(Number(user.following) || 0)}</b>
                <span>following</span>
              </div>
              <div>
                <b>{formatCount(postCount)}</b>
                <span>posts</span>
              </div>
            </div>
          </div>

          <h1 className="pf-name">
            <span className="pf-name__text">{user.displayName}</span>
            {user.verified && (
              <span className="pf-verified" title="Verified">
                <BadgeCheck aria-hidden />
                <span className="sr-only">Verified</span>
              </span>
            )}
          </h1>
          {user.bio && <p className="pf-bio">{user.bio}</p>}

          <div className="pf-actions">
            {isOwn ? (
              <>
                <button
                  type="button"
                  className="pf-cta pf-actions__main"
                  onClick={() => router.push("/profile/edit")}
                >
                  Edit profile
                </button>
                <button type="button" className="pf-cta" onClick={() => router.push("/saved")}>
                  Saved
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => toggle(user.displayName)}
                aria-pressed={following}
                disabled={busy}
                className={`pf-cta pf-actions__main ${following ? "pf-cta--following" : "pf-cta--follow"}`}
              >
                {following ? "Following" : "Follow"}
              </button>
            )}
          </div>

          {!isOwn && user.isPrivateAccount && !following && (
            <p className="pf-public-privateNote" role="status">
              <Lock size={14} strokeWidth={2} aria-hidden />
              This account is private  -  follow to see their profile and videos.
            </p>
          )}
        </section>

        <nav className="pf-tabs" aria-label="Profile posts">
          <span className="pf-tab is-on" aria-current="page">
            <Grid3x3 aria-hidden />
            Videos{postCount > 0 ? ` · ${postCount}` : ""}
          </span>
        </nav>

        {videosLoading ? (
          <div className="pf-public-skel" aria-label="Loading videos">
            <div className="pf-public-skelGrid" aria-hidden>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="pf-public-skelTile" />
              ))}
            </div>
          </div>
        ) : (
          <div className="pf-grid">
            {videos.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => router.push(`/feed?v=${v.id}`)}
                className="pf-cell"
                aria-label={`Open video: ${v.caption || v.product?.title || "untitled"}`}
              >
                <span className="pf-poster">
                  <OptimizedImage src={optimizedImageUrl(v.posterUrl, { width: 320 })} alt="" width={320} />
                </span>
                <span className="pf-cell__meta">
                  <span>{formatCount(v.likes)}</span>
                  <b>{formatPrice(v.product.price)}</b>
                </span>
              </button>
            ))}
          </div>
        )}

        {!videosLoading && videos.length === 0 && (
          <div className="pf-empty">
            <span className="pf-emptyIcon" aria-hidden>
              <Clapperboard size={24} strokeWidth={1.75} />
            </span>
            <p className="pf-emptyTitle">{t["states.profile_empty_title"]}</p>
            <p className="pf-emptySub">
              {isOwn
                ? canUpload
                  ? t["states.profile_empty_sub_upload"]
                  : t["states.profile_empty_sub_follow"]
                : t["states.profile_empty_sub_check"]}
            </p>
            <button
              type="button"
              className="pf-emptyCta"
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

        <p className="pf-foot">Posts are reviews. Tap one for the product and the creator&rsquo;s notes.</p>
      </div>
    </main>
  );
}
