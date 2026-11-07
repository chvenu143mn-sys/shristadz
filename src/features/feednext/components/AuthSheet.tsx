"use client";

import Link from "next/link";
import { useRef } from "react";
import { X } from "lucide-react";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useContent } from "@/lib/use-content";
import type { FeedIntent } from "../interactions";

type AuthSheetProps = {
  intent: FeedIntent;
  videoId?: string;
  onClose: () => void;
};

const COPY: Record<FeedIntent, { title: string; sub: string }> = {
  like: {
    title: "Like this video",
    sub: "Sign in to like videos and build your saved feed.",
  },
  save: {
    title: "Save for later",
    sub: "Sign in to save product videos and come back to them anytime.",
  },
  follow: {
    title: "Follow this creator",
    sub: "Sign in to follow creators and see their new videos in Following.",
  },
  comment: {
    title: "Join the conversation",
    sub: "Sign in to comment on videos and talk with creators.",
  },
  share: {
    title: "Share this video",
    sub: "Sign in to share product videos with friends.",
  },
  upload: {
    title: "Upload your first video",
    sub: "Sign in to upload product videos and start earning trust.",
  },
  report: {
    title: "Report this video",
    sub: "Sign in to report content and help keep Getnayi safe.",
  },
};

export function AuthSheet({ intent, videoId, onClose }: AuthSheetProps) {
  const defaultCopy = COPY[intent] ?? COPY.like;
  const { entries: t } = useContent({
    "authsheet.like.title": "Like this video",
    "authsheet.like.sub": "Sign in to like videos and build your saved feed.",
    "authsheet.save.title": "Save for later",
    "authsheet.save.sub": "Sign in to save product videos and come back to them anytime.",
    "authsheet.follow.title": "Follow this creator",
    "authsheet.follow.sub": "Sign in to follow creators and see their new videos in Following.",
    "authsheet.comment.title": "Join the conversation",
    "authsheet.comment.sub": "Sign in to comment on videos and talk with creators.",
    "authsheet.share.title": "Share this video",
    "authsheet.share.sub": "Sign in to share product videos with friends.",
    "authsheet.upload.title": "Upload your first video",
    "authsheet.upload.sub": "Sign in to upload product videos and start earning trust.",
    "authsheet.report.title": "Report this video",
    "authsheet.report.sub": "Sign in to report content and help keep Getnayi safe.",
    "authsheet.header": "Sign in to Getnayi",
    "authsheet.close": "Close",
    "authsheet.sign_in": "Sign in",
    "authsheet.later": "Maybe later",
    "authsheet.dialog": "Sign in",
  });
  const copy = {
    title: t[`authsheet.${intent}.title`] || defaultCopy.title,
    sub: t[`authsheet.${intent}.sub`] || defaultCopy.sub,
  };
  const redirect = videoId ? `/feed?v=${videoId}` : "/feed";
  const href = `/login?redirect=${encodeURIComponent(redirect)}`;
  const sheetRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(sheetRef, true);

  return (
    <>
      <div className="fn-sheet-scrim" onClick={onClose} aria-hidden />
      <div className="fn-sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={t["authsheet.dialog"]}>
        <div className="fn-sheet-panel">
          <div className="fn-sheet-handle" aria-hidden />
          <div className="fn-sheet-header">
            <span className="fn-sheet-title">{t["authsheet.header"]}</span>
            <button type="button" className="fn-sheet-close" onClick={onClose} aria-label={t["authsheet.close"]}>
              <X size={16} strokeWidth={2.2} />
            </button>
          </div>
          <div className="fn-auth-body">
            <span className="fn-auth-title">{copy.title}</span>
            <p className="fn-auth-sub" style={{ margin: 0 }}>
              {copy.sub}
            </p>
          </div>
          <Link href={href} className="fn-sheet-cta" style={{ textDecoration: "none" }}>
            {t["authsheet.sign_in"]}
          </Link>
          <button type="button" className="fn-auth-later" onClick={onClose}>
            {t["authsheet.later"]}
          </button>
        </div>
      </div>
    </>
  );
}
