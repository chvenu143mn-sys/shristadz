"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { cn } from "@/utils/cn";

export type TrustLabel =
  | "PAID_PARTNERSHIP"
  | "AFFILIATE"
  | "SELF_PURCHASED"
  | "IDENTITY_VERIFIED";

const TRUST_LABEL_TEXT: Record<TrustLabel, string> = {
  PAID_PARTNERSHIP: "Paid partnership",
  AFFILIATE: "Affiliate link",
  SELF_PURCHASED: "Bought by creator",
  IDENTITY_VERIFIED: "Identity verified",
};

type ContentDockProps = {
  creator: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    verified: boolean;
  };
  caption: string;
  labels?: TrustLabel[];
  verdict?: { goodFor?: string | null; skipIf?: string | null } | null;
  viewerId?: string | null;
  isFollowing?: boolean;
  onToggleFollow?: () => void;
};

export function ContentDock({
  creator,
  caption,
  labels = [],
  verdict,
  viewerId,
  isFollowing = false,
  onToggleFollow,
}: ContentDockProps) {
  const [expanded, setExpanded] = useState(false);

  const isOwn = viewerId != null && viewerId === creator.id;
  const showFollow = !!onToggleFollow && !isOwn;

  return (
    <div className="absolute bottom-0 left-0 right-[84px] z-chrome p-4 pb-[calc(80px+env(safe-area-inset-bottom))]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="block w-full text-left"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2.5">
          <Avatar src={creator.avatarUrl} alt={creator.displayName} size={36} />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-headline leading-tight text-white">
                {creator.displayName}
              </span>
              {creator.verified && <VerifiedBadge size={14} />}
              {showFollow && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={isFollowing ? `Unfollow ${creator.displayName}` : `Follow ${creator.displayName}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFollow?.();
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    e.stopPropagation();
                    onToggleFollow?.();
                  }}
                  className="rounded-full border border-white/80 bg-black/20 px-2.5 py-0.5 text-micro font-semibold text-white backdrop-blur-md transition-colors duration-state ease-calm hover:bg-white hover:text-black"
                >
                  {isFollowing ? "Following" : "Follow"}
                </span>
              )}
            </div>

            <p className="mt-1 text-body leading-snug text-white line-clamp-2">
              {caption}
              <ChevronDown
                size={14}
                strokeWidth={1.75}
                className={cn(
                  "ml-1 inline transition-transform duration-state ease-calm",
                  expanded && "rotate-180"
                )}
              />
            </p>

            {labels.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {labels.map((label) => (
                  <span
                    key={label}
                    className="rounded-full border border-white/30 bg-black/30 px-2 py-0.5 text-micro font-medium text-white backdrop-blur-md"
                  >
                    {TRUST_LABEL_TEXT[label]}
                  </span>
                ))}
              </div>
            )}

            {expanded && verdict && (verdict.goodFor || verdict.skipIf) && (
              <div className="mt-2 space-y-0.5 rounded-rmd bg-black/30 p-2.5 backdrop-blur-md">
                {verdict.goodFor && (
                  <p className="text-caption leading-snug text-white">
                    <span className="font-semibold">Good for:</span> {verdict.goodFor}
                  </p>
                )}
                {verdict.skipIf && (
                  <p className="text-caption leading-snug text-white">
                    <span className="font-semibold">Skip if:</span> {verdict.skipIf}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </button>
    </div>
  );
}
