/**
 * Feed screen skeleton — typed video feed with infinite scroll.
 *
 * - `FlatList` with `pagingEnabled` (one video per viewport), tuned render
 *   windows, end-reached paging and pull-to-refresh.
 * - State comes from the pure `feedListReducer`; network from `fetchFeedPage`.
 * - `VideoCell` is a thumbnail placeholder. The native video player swaps in at
 *   the clearly marked integration point (see comment below).
 */

import { useCallback, useEffect, useReducer, useRef } from "react";
import {
  ActivityIndicator,
  FlatList,
  ImageBackground,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";

import { fetchFeedPage, type FeedTab, type FeedVideo } from "./api";
import { FEED_LIST_INITIAL_STATE, feedListReducer } from "./feedList";

interface FeedScreenProps {
  tab?: FeedTab;
}

export function FeedScreen({ tab = "for-you" }: FeedScreenProps) {
  const [state, dispatch] = useReducer(feedListReducer, FEED_LIST_INITIAL_STATE);

  // Request bookkeeping lives in refs mutated only from async handlers (never
  // during render): `busyRef` guards against overlapping requests, `cursorRef`
  // tracks the latest page cursor for end-reached paging.
  const busyRef = useRef(false);
  const cursorRef = useRef<string | undefined>(undefined);

  const runRequest = useCallback(
    async (mode: "initial" | "append" | "refresh", signal?: AbortSignal, cursor?: string) => {
      busyRef.current = true;
      dispatch({ type: "loadStart" });
      try {
        const page = await fetchFeedPage({ tab, cursor, signal });
        dispatch({ type: "loadSuccess", page, mode });
        cursorRef.current = page.nextCursor ?? undefined;
      } catch (err) {
        if (signal?.aborted) return;
        const message = err instanceof Error ? err.message : "Failed to load feed";
        dispatch({ type: "loadFailure", message });
      } finally {
        busyRef.current = false;
      }
    },
    [tab],
  );

  useEffect(() => {
    const controller = new AbortController();
    cursorRef.current = undefined;
    dispatch({ type: "reset" });
    void runRequest("initial", controller.signal);
    return () => controller.abort();
  }, [runRequest]);

  const handleEndReached = useCallback(() => {
    if (busyRef.current) return;
    const cursor = cursorRef.current;
    if (!cursor) return;
    void runRequest("append", undefined, cursor);
  }, [runRequest]);

  const handleRefresh = useCallback(() => {
    if (busyRef.current) return;
    void runRequest("refresh");
  }, [runRequest]);

  return (
    <FlatList<FeedVideo>
      style={styles.list}
      data={state.videos}
      keyExtractor={(video) => video.id}
      renderItem={({ item, index }) => <VideoCell video={item} active={index === 0} />}
      pagingEnabled
      initialNumToRender={2}
      windowSize={3}
      maxToRenderPerBatch={3}
      onEndReached={handleEndReached}
      onEndReachedThreshold={0.5}
      refreshControl={
        <RefreshControl refreshing={state.status === "refreshing"} onRefresh={handleRefresh} />
      }
      ListEmptyComponent={
        state.status === "loading" || state.status === "idle" ? (
          <View style={styles.empty}>
            <ActivityIndicator color="#E8491D" />
          </View>
        ) : null
      }
      ListFooterComponent={
        state.status === "paging" ? (
          <View style={styles.footer}>
            <ActivityIndicator color="#E8491D" />
          </View>
        ) : null
      }
    />
  );
}

function VideoCell({ video, active }: { video: FeedVideo; active: boolean }) {
  // Only the active cell owns a native player; inactive cells stay on the
  // thumbnail (unlimited players = memory/bandwidth blowup). HLS renditions
  // play natively via expo-video; preload futures can be added later via
  // `player.preload()` when the next cell becomes active.
  const player = useVideoPlayer(active ? { uri: video.videoUrl } : null, (p) => {
    p.loop = true;
    p.muted = true;
  });

  return (
    <View style={styles.cell}>
      {active ? (
        <VideoView player={player} style={styles.thumbnail} contentFit="cover" nativeControls={false} />
      ) : (
        <ImageBackground source={{ uri: video.thumbnailUrl }} style={styles.thumbnail} resizeMode="cover" />
      )}
      <View style={styles.overlay}>
        <Text style={styles.title} numberOfLines={2}>
          {video.title}
        </Text>
        <Text style={styles.creator} numberOfLines={1}>
          @{video.creator.username}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
    backgroundColor: "#000000",
  },
  cell: {
    flex: 1,
  },
  thumbnail: {
    flex: 1,
    justifyContent: "flex-end",
  },
  overlay: {
    padding: 16,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  title: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  creator: {
    color: "#D7D9DE",
    fontSize: 13,
    marginTop: 4,
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
});
