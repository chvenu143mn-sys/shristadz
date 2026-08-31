"use client";

import type { FeedGeometry } from "../../geometry";
import { FEED_CONSTANTS } from "../../geometry";
import { TopBar } from "../../components/TopBar";
import { BottomNav } from "@/components/navigation/BottomNav";

type FeedChromeProps = {
  tab: "for-you" | "following";
  onTabChange: (tab: "for-you" | "following") => void;
  soundOn: boolean;
  onToggleSound: () => void;
  chromeGeom: FeedGeometry;
  safeBottom: number;
};

export function FeedChrome({ tab, onTabChange, soundOn, onToggleSound, chromeGeom, safeBottom }: FeedChromeProps) {
  return (
    <>
      <TopBar
        tab={tab}
        onTabChange={onTabChange}
        soundOn={soundOn}
        onToggleSound={onToggleSound}
        style={{ top: chromeGeom.topBarTop, height: FEED_CONSTANTS.topBarHeight }}
      />
      <BottomNav variant="feed" safeBottom={safeBottom} />
    </>
  );
}
