"use client";

import Link from "next/link";
import { Compass, Flame, RotateCcw } from "lucide-react";

type EndCardProps = {
  onRefresh: () => void;
};

export function EndCard({ onRefresh }: EndCardProps) {
  return (
    <div className="fn-end">
      <p className="fn-state-title" style={{ margin: 0 }}>
        You&apos;re all caught up
      </p>
      <p className="fn-state-sub" style={{ margin: 0 }}>
        You&apos;ve watched everything here. Fresh drops and trending reviews are one tap away.
      </p>
      <button type="button" className="fn-state-btn" onClick={onRefresh}>
        <RotateCcw size={16} strokeWidth={2} aria-hidden />
        Watch again
      </button>
      <Link href="/discover" className="fn-state-btn">
        <Compass size={16} strokeWidth={2} aria-hidden />
        Explore Discover
      </Link>
      <Link href="/trending" className="fn-state-btn">
        <Flame size={16} strokeWidth={2} aria-hidden />
        Today&apos;s trending
      </Link>
    </div>
  );
}
