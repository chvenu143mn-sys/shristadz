"use client";

import { memo } from "react";
import type { FeedGeometry } from "../../geometry";
import { FEED_CONSTANTS } from "../../geometry";
import { TopBar } from "../../components/TopBar";

type FeedChromeProps = {
  tab: "for-you" | "following";
  onTabChange: (tab: "for-you" | "following") => void;
  soundOn: boolean;
  onToggleSound: () => void;
  chromeGeom: FeedGeometry;
  safeBottom: number;
};

function FeedChromeView({ tab, onTabChange, soundOn, onToggleSound, chromeGeom }: FeedChromeProps) {
  return (
    <TopBar
      tab={tab}
      onTabChange={onTabChange}
      soundOn={soundOn}
      onToggleSound={onToggleSound}
      style={{ top: chromeGeom.topBarTop, height: FEED_CONSTANTS.topBarHeight }}
    />
  );
}

function areChromePropsEqual(prev: FeedChromeProps, next: FeedChromeProps) {
  // onTabChange/onToggleSound are stable useCallbacks; the inline style
  // derives from the compared chromeGeom, so it is intentionally not compared.
  return (
    prev.tab === next.tab &&
    prev.soundOn === next.soundOn &&
    prev.chromeGeom === next.chromeGeom &&
    prev.safeBottom === next.safeBottom
  );
}

export const FeedChrome = memo(FeedChromeView, areChromePropsEqual);
