import React, { useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  RefreshControl,
  Dimensions,
  Image,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { apiFetch } from "../../lib/api";
import { colors, radius, spacing, typography } from "../../lib/tokens";
import { EmptyState } from "../../components/EmptyState";
import { Skeleton } from "../../components/Skeleton";

const { width: W } = Dimensions.get("window");
const CELL = (W - 3) / 3;

interface SavedVideo {
  id: string;
  thumbnailUrl: string;
  viewCount: number;
  title: string;
}

interface SavedPage {
  videos: SavedVideo[];
  nextCursor?: string;
}

export function SavedScreen() {
  const [videos, setVideos] = useState<SavedVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [paging, setPaging] = useState(false);
  const cursorRef = useRef<string | undefined>(undefined);
  const busyRef = useRef(false);

  async function load(mode: "initial" | "append" | "refresh") {
    if (busyRef.current) return;
    busyRef.current = true;
    if (mode === "initial") setLoading(true);
    if (mode === "refresh") setRefreshing(true);
    if (mode === "append") setPaging(true);
    try {
      const cursor = mode === "append" ? cursorRef.current : undefined;
      const params = new URLSearchParams({ limit: "30" });
      if (cursor) params.set("cursor", cursor);
      const data = await apiFetch<SavedPage>(`/api/saved?${params}`);
      cursorRef.current = data.nextCursor;
      setVideos((prev) =>
        mode === "append" ? [...prev, ...data.videos] : data.videos
      );
    } catch {
      // silent
    } finally {
      busyRef.current = false;
      setLoading(false);
      setRefreshing(false);
      setPaging(false);
    }
  }

  useEffect(() => { void load("initial"); }, []);

  const handleEndReached = useCallback(() => {
    if (!cursorRef.current || busyRef.current) return;
    void load("append");
  }, []);

  if (loading) {
    return (
      <View style={styles.root}>
        <Text style={styles.header}>Saved</Text>
        <View style={styles.grid}>
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton key={i} width={CELL} height={CELL * 1.4} borderRadius={0} />
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Text style={styles.header}>Saved</Text>
      {videos.length === 0 ? (
        <EmptyState icon="🔖" title="Nothing saved yet" body="Videos you save appear here" />
      ) : (
        <FlatList
          data={videos}
          keyExtractor={(v) => v.id}
          numColumns={3}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.5}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => load("refresh")} tintColor={colors.accent} />
          }
          ListFooterComponent={paging ? <ActivityIndicator color={colors.accent} style={{ padding: 16 }} /> : null}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.cell} activeOpacity={0.85}>
              <Image source={{ uri: item.thumbnailUrl }} style={styles.thumb} resizeMode="cover" />
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    ...typography.title,
    color: colors.ink,
    paddingHorizontal: spacing.lg,
    paddingTop: 56,
    paddingBottom: spacing.lg,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 1 },
  cell: { width: CELL, height: CELL * 1.4 },
  thumb: { width: "100%", height: "100%", backgroundColor: colors.surface },
});
