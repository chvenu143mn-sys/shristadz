/**
 * Full FeedScreen — vertical snap-scroll video feed with FeedTabs,
 * VideoCard (video + action rail + creator row + product dock).
 */
import React, { useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  Dimensions,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
  ActivityIndicator,
  Text,
} from "react-native";
import { fetchFeedPage, type FeedPage, type FeedTab, type FeedVideo } from "./api";
import { FEED_LIST_INITIAL_STATE, feedListReducer } from "./feedList";
import { VideoCard } from "./VideoCard";
import { FeedTabs } from "./FeedTabs";
import { colors } from "../../lib/tokens";

const { height: SCREEN_HEIGHT } = Dimensions.get("window");

export function FeedScreen() {
  const [activeTab, setActiveTab] = useState<FeedTab>("for-you");
  const [state, dispatch] = useReducer(feedListReducer, FEED_LIST_INITIAL_STATE);
  const [activeIndex, setActiveIndex] = useState(0);
  const busyRef = useRef(false);
  const cursorRef = useRef<string | undefined>(undefined);
  // Guards against a stale response landing after a newer one: switching the
  // For You / Following tab while a request is in flight used to let the older
  // response win, so the list showed the other tab's videos.
  const requestIdRef = useRef(0);
  // Per-tab page cache. Switching For You -> Following -> For You used to
  // refetch the first tab from scratch every time; the already-loaded page is
  // kept so the switch renders instantly.
  const pagesRef = useRef<Record<string, FeedPage | undefined>>({});
  // Per-tab scroll position, restored on the way back.
  const indicesRef = useRef<Record<string, number>>({});
  const activeTabRef = useRef<FeedTab>(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const runRequest = useCallback(
    async (
      mode: "initial" | "append" | "refresh",
      signal?: AbortSignal,
      cursor?: string
    ) => {
      busyRef.current = true;
      const requestId = ++requestIdRef.current;
      dispatch({ type: "loadStart" });
      try {
        const page = await fetchFeedPage({ tab: activeTab, cursor, signal });
        if (requestId !== requestIdRef.current) return;
        if (mode === "initial" || mode === "refresh") {
          pagesRef.current[activeTab] = page;
        }
        dispatch({ type: "loadSuccess", page, mode });
        cursorRef.current = page.nextCursor ?? undefined;
      } catch (err) {
        if (signal?.aborted) return;
        if (requestId !== requestIdRef.current) return;
        dispatch({
          type: "loadFailure",
          message: err instanceof Error ? err.message : "Failed to load feed",
        });
      } finally {
        if (requestId === requestIdRef.current) {
          busyRef.current = false;
        }
      }
    },
    [activeTab]
  );

  useEffect(() => {
    const cached = pagesRef.current[activeTab];
    if (cached) {
      // Already loaded in this session: render it immediately instead of
      // refetching. This is what makes the tab switch feel instant.
      dispatch({ type: "loadSuccess", page: cached, mode: "initial" });
      cursorRef.current = cached.nextCursor ?? undefined;
      setActiveIndex(indicesRef.current[activeTab] ?? 0);
      return;
    }
    const controller = new AbortController();
    cursorRef.current = undefined;
    dispatch({ type: "reset" });
    setActiveIndex(0);
    void runRequest("initial", controller.signal);
    return () => controller.abort();
  }, [runRequest, activeTab]);

  const handleEndReached = useCallback(() => {
    if (busyRef.current || !cursorRef.current) return;
    void runRequest("append", undefined, cursorRef.current);
  }, [runRequest]);

  const handleRefresh = useCallback(() => {
    if (busyRef.current) return;
    void runRequest("refresh");
  }, [runRequest]);

  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 80 });
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: Array<{ index: number | null }> }) => {
      const first = viewableItems[0];
      if (first && first.index != null) {
        indicesRef.current[activeTabRef.current] = first.index;
        setActiveIndex(first.index);
      }
    }
  );

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: SCREEN_HEIGHT,
      offset: SCREEN_HEIGHT * index,
      index,
    }),
    []
  );

  return (
    <View style={styles.root}>
      {/* Feed tabs: Following | For You */}
      <View style={styles.tabsWrapper} pointerEvents="box-none">
        <FeedTabs activeTab={activeTab} onTabChange={setActiveTab} />
      </View>

      {state.status === "loading" || state.status === "idle" ? (
        <View style={styles.loader}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : state.status === "error" ? (
        <View style={styles.loader}>
          <Text style={styles.errorText}>{state.error}</Text>
        </View>
      ) : (
        <FlatList<FeedVideo>
          data={state.videos}
          keyExtractor={(v) => v.id}
          renderItem={({ item, index }) => (
            <VideoCard video={item} isActive={index === activeIndex} />
          )}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          getItemLayout={getItemLayout}
          initialNumToRender={2}
          windowSize={3}
          maxToRenderPerBatch={2}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.5}
          onViewableItemsChanged={onViewableItemsChanged.current}
          viewabilityConfig={viewabilityConfig.current}
          refreshControl={
            <RefreshControl
              refreshing={state.status === "refreshing"}
              onRefresh={handleRefresh}
              tintColor={colors.accent}
            />
          }
          ListFooterComponent={
            state.status === "paging" ? (
              <View style={styles.pager}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  tabsWrapper: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  loader: { flex: 1, alignItems: "center", justifyContent: "center" },
  errorText: { color: colors.ink2, fontSize: 14 },
  pager: { height: 48, alignItems: "center", justifyContent: "center" },
});
