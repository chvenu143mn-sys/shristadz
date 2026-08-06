"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Share2, Heart, Grid3x3 } from "lucide-react";
import { apiCreator, apiVideo } from "@/features/feed/mappers";
import type { Creator, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { useShare } from "@/hooks/useShare";
import { useFollow } from "@/hooks/useFollow";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { cn } from "@/utils/cn";
import { userShareUrl } from "@/lib/share";

export default function PublicProfilePage(props: { params: Promise<{ username: string }> }) {
  const params = use(props.params);
  const { username } = params;
  const router = useRouter();
  const share = useShare();
  const [user, setUser] = useState<Creator | null | undefined>(undefined);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const { following, setFollowing, toggle, isOwn, busy } = useFollow(user?.id);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/users/by-username/${encodeURIComponent(username)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json?.user) return;
        const mapped = apiCreator(json.user);
        setUser(mapped);
        setFollowing(!!json.user.isFollowing);
        return fetch(`/api/feed?creatorId=${mapped.id}`);
      })
      .then((r) => (r?.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return;
        setVideos((json?.videos ?? []).map(apiVideo));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [username, setFollowing]);

  if (user === undefined) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-bg">
        <p className="text-caption text-ink-3">Loading…</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-bg px-6 text-center">
        <p className="text-headline text-ink">User not found</p>
        <button onClick={() => router.push("/feed")} className="mt-4 text-caption font-semibold text-accent">
          Go to feed
        </button>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 flex items-center gap-2 bg-bg/85 px-2 py-2.5 backdrop-blur-xl"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-white/8 hover:text-ink"
        >
          <ChevronLeft size={22} strokeWidth={1.75} />
        </button>
        <span className="ml-auto flex items-center gap-1">
          <button
            type="button"
            aria-label="Share profile"
            onClick={() => share({ title: `${user.displayName} on Getnayi`, url: userShareUrl(user.username) })}
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-white/8 hover:text-ink"
          >
            <Share2 size={18} strokeWidth={1.75} />
          </button>
        </span>
      </header>

      <div className="px-4 pt-2">
        <div className="flex items-start gap-4">
          <Avatar src={user.avatarUrl} alt={user.displayName} size={80} />
          <div className="min-w-0 flex-1 pt-1">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-title font-bold tracking-tight">{user.displayName}</h1>
              {user.verified && <VerifiedBadge size={15} />}
            </div>
            <p className="mt-0.5 text-caption text-ink-3">@{user.username}</p>
            <p className="mt-2 text-body text-ink-2">{user.bio}</p>
          </div>
        </div>

        <div className="mt-4 flex gap-6">
          <div>
            <div className="text-headline font-bold tabular-nums">{videos.length}</div>
            <div className="text-caption text-ink-3">Posts</div>
          </div>
          <div>
            <div className="text-headline font-bold tabular-nums">{user.followers}</div>
            <div className="text-caption text-ink-3">Followers</div>
          </div>
          <div>
            <div className="text-headline font-bold tabular-nums">{user.following}</div>
            <div className="text-caption text-ink-3">Following</div>
          </div>
        </div>

        {!isOwn && (
          <button
            type="button"
            onClick={() => toggle(user.displayName)}
            aria-pressed={following}
            disabled={busy}
            className={cn(
              "mt-4 w-full rounded-full py-2.5 text-label font-semibold transition-colors duration-state ease-calm active:scale-[0.98]",
              following ? "border border-line text-ink" : "bg-accent text-accent-ink"
            )}
          >
            {following ? "Following" : "Follow"}
          </button>
        )}
      </div>

      <div className="mt-5 flex items-center gap-1.5 border-b border-line px-4 pb-2">
        <Grid3x3 size={15} strokeWidth={1.75} className="text-ink-2" />
        <span className="text-caption font-medium text-ink-2">Videos</span>
      </div>

      <div className="grid grid-cols-3 gap-0.5 pt-0.5">
        {videos.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => router.push(`/feed?v=${v.id}`)}
            className="group relative aspect-[3/4] overflow-hidden bg-surface-2"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.posterUrl} alt="" className="h-full w-full object-cover transition-transform duration-state ease-calm group-active:scale-[0.98]" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-1.5">
              <div className="flex items-center gap-1 text-micro text-ink">
                <Heart size={10} strokeWidth={2} fill="currentColor" className="text-like" />
                <span className="tabular-nums">{formatCount(v.likes)}</span>
              </div>
            </div>
          </button>
        ))}
      </div>

      {videos.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <p className="text-headline">No videos yet</p>
          <p className="mt-1 text-body text-ink-3">Check back soon.</p>
        </div>
      )}
    </main>
  );
}