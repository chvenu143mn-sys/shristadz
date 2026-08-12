"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { cn } from "@/utils/cn";

type ContentDockProps = {
  creator: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    verified: boolean;
  };
  caption: string;
  category?: string;
};

export function ContentDock({ creator, caption, category }: ContentDockProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="absolute bottom-0 left-0 z-chrome p-4 pb-[calc(80px+env(safe-area-inset-bottom))]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="block w-full text-left"
      >
        <div className={cn("flex items-center gap-2.5 transition-all", expanded && "gap-3")}>
          <Avatar src={creator.avatarUrl} alt={creator.displayName} size={36} />
          
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="truncate text-headline leading-tight text-white">{creator.displayName}</span>
              {creator.verified && <VerifiedBadge size={14} />}
            </div>
            
            <p className="mt-1 max-w-[280px] text-body leading-snug text-white line-clamp-2">
              {caption}
              {expanded ? (
                <ChevronDown size={14} strokeWidth={1.75} className="ml-1 inline" />
              ) : (
                <ChevronRight size={14} strokeWidth={1.75} className="ml-1 inline text-white/60" />
              )}
            </p>
            
            {category && expanded && (
              <span className="mt-1 block text-micro text-white/60">
                Category: {category}
              </span>
            )}
          </div>
        </div>
      </button>
    </div>
  );
}
