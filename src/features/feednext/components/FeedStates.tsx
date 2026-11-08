"use client";

import Link from "next/link";
import { Compass, RotateCcw, TriangleAlert, Video } from "lucide-react";
import { useContent } from "@/lib/use-content";

export function FeedLoadingState({ poster }: { poster?: string | null }) {
  const { entries: t } = useContent({
    "states.feed_loading_label": "Loading feed",
  });
  return (
    <div className="fn-state" role="status" aria-label={t["states.feed_loading_label"]}>
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" decoding="async" src={poster} alt="" className="fn-loading-poster" />
      ) : null}
      <div className="fn-spinner" />
    </div>
  );
}

export function FeedErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { entries: t } = useContent({
    "states.feed_error_title": "Couldn't load videos",
    "states.feed_retry": "Retry",
  });
  return (
    <div className="fn-state">
      <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
      <p className="fn-state-title" style={{ margin: 0 }}>
        {t["states.feed_error_title"]}
      </p>
      <p className="fn-state-sub" style={{ margin: 0 }}>
        {message}
      </p>
      <button type="button" className="fn-state-btn" onClick={onRetry}>
        <RotateCcw size={16} strokeWidth={2} aria-hidden />
        {t["states.feed_retry"]}
      </button>
    </div>
  );
}

export function FeedEmptyState({
  tab,
  canUpload,
}: {
  tab: "for-you" | "following";
  canUpload: boolean;
}) {
  const { entries: t } = useContent({
    "states.feed_empty_title": "No videos yet",
    "states.feed_empty_sub_following": "Follow some creators to see their videos here.",
    "states.feed_empty_action_find": "Find creators",
    "states.feed_empty_sub_upload": "Be the first to upload a product video.",
    "states.feed_empty_action_upload": "Upload a video",
    "states.feed_empty_sub_generic": "New product reviews are on the way.",
    "states.feed_empty_action_trending": "See trending videos",
  });
  const plan = feedEmptyPlan(tab, canUpload, {
    following: {
      sub: t["states.feed_empty_sub_following"],
      label: t["states.feed_empty_action_find"],
    },
    upload: {
      sub: t["states.feed_empty_sub_upload"],
      label: t["states.feed_empty_action_upload"],
    },
    generic: {
      sub: t["states.feed_empty_sub_generic"],
      label: t["states.feed_empty_action_trending"],
    },
  });
  return (
    <div className="fn-state">
      <Video size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" style={{ marginBottom: 8 }} />
      <p className="fn-state-title" style={{ margin: 0 }}>
        {t["states.feed_empty_title"]}
      </p>
      <p className="fn-state-sub" style={{ margin: 0 }}>
        {plan.sub}
      </p>
      {plan.href ? (
        <Link href={plan.href} className={`fn-state-btn${plan.primary ? " fn-state-btn--primary" : ""}`}>
          <Compass size={16} strokeWidth={2} aria-hidden />
          {plan.label}
        </Link>
      ) : null}
    </div>
  );
}

const DEFAULT_EMPTY_PLAN_COPY = {
  following: {
    sub: "Follow some creators to see their videos here.",
    label: "Find creators",
  },
  upload: {
    sub: "Be the first to upload a product video.",
    label: "Upload a video",
  },
  generic: {
    sub: "New product reviews are on the way.",
    label: "See trending videos",
  },
};

/**
 * Pure copy/action selection for the feed empty state. Kept as a pure function
 * so the per-tab, permission-aware contract is unit-testable without rendering.
 * An optional copy map (from the CMS) overrides the default literals.
 */
export function feedEmptyPlan(
  tab: "for-you" | "following",
  canUpload: boolean,
  copy?: {
    following: { sub: string; label: string };
    upload: { sub: string; label: string };
    generic: { sub: string; label: string };
  }
): {
  sub: string;
  label: string | null;
  href: string | null;
  primary: boolean;
} {
  const c = copy ?? DEFAULT_EMPTY_PLAN_COPY;
  if (tab === "following") {
    return {
      sub: c.following.sub,
      label: c.following.label,
      href: "/discover",
      primary: false,
    };
  }
  if (canUpload) {
    return {
      sub: c.upload.sub,
      label: c.upload.label,
      href: "/upload",
      primary: true,
    };
  }
  return {
    sub: c.generic.sub,
    label: c.generic.label,
    href: "/trending",
    primary: false,
  };
}
