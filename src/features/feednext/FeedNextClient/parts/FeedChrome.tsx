"use client";

import { memo } from "react";
import type { FeedGeometry } from "../../geometry";
import { FEED_CONSTANTS } from "../../geometry";
import { TopBar } from "../../components/TopBar";
import type { FeedTabId } from "@/lib/navigation";

type FeedChromeProps = {
  tab: FeedTabId;
  onTabChange: (tab: FeedTabId) => void;
  chromeGeom: FeedGeometry;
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
    prev.chromeGeom === next.chromeGeom
  );
}

export const FeedChrome = memo(FeedChromeView, areChromePropsEqual);
