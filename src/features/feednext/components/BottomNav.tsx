"use client";

import Link from "next/link";
import { Bell, Compass, Home, Plus, User } from "lucide-react";
import { FEED_CONSTANTS } from "../geometry";

type BottomNavProps = {
  safeBottom: number;
};

export function BottomNav({ safeBottom }: BottomNavProps) {
  const height = FEED_CONSTANTS.navHeightContent + safeBottom;
  return (
    <nav className="fn-nav" style={{ height, paddingBottom: safeBottom }} aria-label="Primary">
      <Link href="/feed" className="fn-nav-item active" aria-current="page">
        <Home size={19} strokeWidth={2} />
        <span className="fn-nav-label">Home</span>
      </Link>
      <Link href="/discover" className="fn-nav-item">
        <Compass size={19} strokeWidth={2} />
        <span className="fn-nav-label">Discover</span>
      </Link>
      <span className="fn-nav-create">
        <Link href="/upload" className="fn-nav-create-btn" aria-label="Upload video">
          <Plus size={18} strokeWidth={2.2} />
        </Link>
      </span>
      <Link href="/activity" className="fn-nav-item">
        <Bell size={19} strokeWidth={2} />
        <span className="fn-nav-label">Activity</span>
      </Link>
      <Link href="/profile" className="fn-nav-item">
        <User size={19} strokeWidth={2} />
        <span className="fn-nav-label">Profile</span>
      </Link>
    </nav>
  );
}
