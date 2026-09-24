"use client";

import { memo } from "react";
import type { FeedGeometry } from "../../geometry";
import { FEED_CONSTANTS } from "../../geometry";
import { TopBar } from "../../components/TopBar";

type FeedChromeProps = {
  tab: "for-you" | "following";
  onTabChange: (tab: "for-you" | "following") => void;
  chromeGeom: FeedGeometry;
  safeBottom: number;
};

function FeedChromeView({ tab, onTabChange, chromeGeom }: FeedChromeProps) {
  return (
    <TopBar
      tab={tab}
      onTabChange={onTabChange}
      style={{ top: chromeGeom.topBarTop, height: FEED_CONSTANTS.topBarHeight }}
    />
  );
}

function areChromePropsEqual(prev: FeedChromeProps, next: FeedChromeProps) {
  return (
    prev.tab === next.tab &&
    prev.chromeGeom === next.chromeGeom &&
    prev.safeBottom === next.safeBottom
  );
}

export const FeedChrome = memo(FeedChromeView, areChromePropsEqual);
