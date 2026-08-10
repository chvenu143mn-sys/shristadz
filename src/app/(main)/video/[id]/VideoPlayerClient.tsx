"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, MessageCircle, Share2, Bookmark, X, ChevronDown } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { formatCount } from "@/utils/format";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";
import { videoShareUrl } from "@/lib/share";

interface VideoPlayerClientProps {
  post: import("@/types").VideoPost;
}

export function VideoPlayerClient({ post }: VideoPlayerClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isLiked, setIsLiked] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [likeCount, setLikeCount] = useState(post.likes);
  const [showCreatorInfo, setShowCreatorInfo] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const handleLike = () => {
    const next = !isLiked;
    setIsLiked(next);
    setLikeCount(prev => prev + (next ? 1 : -1));
    toast(next ? "Liked this video" : "Removed like");
  };

  const handleSave = () => {
    const next = !isSaved;
    setIsSaved(next);
    toast(next ? "Video saved" : "Video removed from saves");
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(videoShareUrl(post.id));
      toast("Link copied to clipboard");
    } catch {
      toast("Failed to copy link");
    }
  };

  const handleVideoProgress = (time: number, duration: number) => {
    setProgress((time / duration) * 100);
  };

  return (
    <div className="relative h-full w-full bg-black">
      {/* Video Container */}
      <div className="relative h-full w-full">
        <video
          src={post.videoUrl}
          poster={post.posterUrl}
          className="h-full w-full object-cover"
          onClick={() => setShowCreatorInfo(prev => !prev)}
          autoPlay
          loop
          muted={isMuted}
          playsInline
          onTimeUpdate={(e) => {
            const target = e.target as HTMLVideoElement;
            handleVideoProgress(target.currentTime, target.duration);
          }}
          onLoadedMetadata={(e) => {
            const target = e.target as HTMLVideoElement;
            if (!isMuted && target.muted !== isMuted) {
              target.muted = isMuted;
            }
          }}
        />

        {/* Video Controls Overlay */}
        <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
          {/* Top Controls */}
          <div className="flex items-start justify-between p-4 pt-12 pointer-events-auto">
            <button
              onClick={() => router.back()}
              className="flex h-11 w-11 items-center justify-center rounded-full glass text-ink transition-colors hover:bg-white/12"
            >
              <ChevronDown size={22} strokeWidth={1.75} />
            </button>
            
            {post.category && (
              <span className="rounded-full bg-black/50 px-3 py-1.5 text-micro font-medium backdrop-blur-sm">
                #{post.category}
              </span>
            )}
          </div>

          {/* Bottom Content */}
          <div className="pointer-events-auto">
            {/* Progress Bar */}
            <div className="w-full h-1 bg-white/20">
              <div 
                className="h-full bg-white transition-all duration-100"
                style={{ width: `${progress}%` }}
              />
            </div>

            {/* Caption and Actions */}
            <div className="p-4 pb-20">
              <div className="max-w-[80%]">
                <p className="text-body font-semibold text-white line-clamp-2">{post.caption}</p>
                <div className="mt-2 flex items-center gap-2 text-caption text-white/80">
                  <span className="tabular-nums">{formatCount(likeCount)} likes</span>
                  <span>â€¢</span>
                  <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                </div>
              </div>

              {/* Creator Info Expandable */}
              <div className={cn(
                "mt-3 overflow-hidden transition-all duration-300",
                showCreatorInfo ? "max-h-96 opacity-100" : "max-h-0 opacity-0"
              )}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar src={post.creator.avatarUrl} alt={post.creator.displayName} size={44} />
                    <div>
                      <div className="flex items-center gap-1">
                        <span className="text-body font-semibold text-white">{post.creator.displayName}</span>
                        {post.creator.verified && <VerifiedBadge size={13} />}
                      </div>
                      <span className="text-caption text-white/70">@{post.creator.username}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => router.push(`/creator/${post.creator.id}`)}
                    className="text-caption font-medium text-white underline"
                  >
                    View profile
                  </button>
                </div>

                {/* Product Tag */}
                {post.product && (
                  <div 
                    onClick={() => router.push(`/video/${post.id}/product`)}
                    className="mt-3 flex cursor-pointer items-center gap-2 rounded-rmd bg-surface-2 p-2 pr-3"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img 
                      src={post.product.imageUrl} 
                      alt="" 
                      className="h-10 w-10 rounded-rsm object-cover"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-caption text-white/90">{post.product.title}</p>
                      <p className="text-micro text-white/70">â‚¹{post.product.price}</p>
                    </div>
                    <button className="flex h-11 items-center justify-center rounded-full bg-white px-4 text-label font-semibold text-black transition-transform duration-micro ease-calm active:scale-95">
                      Shop
                    </button>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-3 flex items-center justify-between max-w-md">
                <div className="flex items-center gap-4">
                  <button
                    onClick={handleLike}
                    className="group flex flex-col items-center gap-1"
                  >
                    <Heart
                      size={28}
                      className={cn(
                        "transition-colors",
                        isLiked ? "fill-like text-like" : "text-white group-hover:text-white/90"
                      )}
                    />
                    <span className="text-micro tabular-nums text-white/80">{formatCount(likeCount)}</span>
                  </button>

                  <button
                    onClick={() => router.push(`/video/${post.id}/comments`)}
                    className="group flex flex-col items-center gap-1"
                  >
                    <MessageCircle size={28} className="text-white group-hover:text-white/90" />
                    <span className="text-micro tabular-nums text-white/80">{formatCount(post.comments)}</span>
                  </button>

                  <button onClick={handleShare} className="group flex flex-col items-center gap-1">
                    <Share2 size={28} className="text-white group-hover:text-white/90" />
                    <span className="text-micro tabular-nums text-white/80">{formatCount(post.shares)}</span>
                  </button>
                </div>

                <button
                  onClick={handleSave}
                  className="group flex flex-col items-center gap-1"
                >
                  <Bookmark
                    size={28}
                    className={cn(
                      "stroke-white transition-colors",
                      isSaved && "fill-white"
                    )}
                  />
                  <span className="text-micro tabular-nums text-white/80">{formatCount(post.saves)}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mute Toggle */}
        <button
          onClick={() => setIsMuted(!isMuted)}
          className="absolute right-4 bottom-28 flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white/70 backdrop-blur-sm pointer-events-auto"
        >
          {isMuted ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
            </svg>
          )}
        </button>
        {/* Duration Display - add video.duration to VideoPost type later */}
        
      </div>
    </div>
  );
}
