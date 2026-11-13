import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Image,
  StyleSheet,
  Dimensions,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { apiFetch } from "../../lib/api";
import { colors, radius, spacing, typography } from "../../lib/tokens";
import { EmptyState } from "../../components/EmptyState";
import { Skeleton } from "../../components/Skeleton";
import SearchScreen from "../search/SearchScreen";

const { width: W } = Dimensions.get("window");
const CELL = (W - spacing.lg * 2 - spacing.sm) / 2;

interface CategoryChip {
  label: string;
  slug: string;
}

// Fallback used only when /api/categories is unreachable. The slugs are the
// lowercased display names, which is the convention the feed route expects.
const FALLBACK_CATEGORIES: CategoryChip[] = [
  { label: "All", slug: "all" },
  { label: "Tech", slug: "tech" },
  { label: "Beauty", slug: "beauty" },
  { label: "Skincare", slug: "skincare" },
  { label: "Home", slug: "home" },
  { label: "Kitchen", slug: "kitchen" },
  { label: "Fashion", slug: "fashion" },
  { label: "Fitness", slug: "fitness" },
  { label: "Food", slug: "food" },
];

interface DiscoverVideo {
  id: string;
  thumbnailUrl: string;
  title: string;
  viewCount: number;
  creator: { username: string };
}

interface DiscoverPage {
  videos: DiscoverVideo[];
  nextCursor?: string;
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function DiscoverScreen() {
  const [category, setCategory] = useState("all");
  const [chips, setChips] = useState<CategoryChip[]>(FALLBACK_CATEGORIES);
  const [videos, setVideos] = useState<DiscoverVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [paging, setPaging] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const cursorRef = useRef<string | undefined>(undefined);
  const busyRef = useRef(false);
  // Guards against an older response overwriting a newer one (the user can tap
  // a second category while the first is still in flight).
  const requestIdRef = useRef(0);

  const load = useCallback(
    async (mode: "initial" | "refresh" | "append", cat: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      if (mode === "refresh") setRefreshing(true);
      if (mode === "append") setPaging(true);

      const requestId = ++requestIdRef.current;

      try {
        const cursor = mode === "append" ? cursorRef.current : undefined;
        const params = new URLSearchParams({ limit: "20", tab: "for-you" });
        if (cat && cat !== "all") params.set("category", cat);
        if (cursor) params.set("cursor", cursor);

        const data = await apiFetch<DiscoverPage>(`/api/feed?${params.toString()}`);
        if (requestId !== requestIdRef.current) return;

        cursorRef.current = data.nextCursor;
        setVideos((prev) =>
          mode === "append" ? [...prev, ...(data.videos ?? [])] : (data.videos ?? [])
        );
      } catch {
        if (requestId !== requestIdRef.current) return;
        setVideos([]);
      } finally {
        if (requestId === requestIdRef.current) {
          busyRef.current = false;
          setLoading(false);
          setRefreshing(false);
          setPaging(false);
        }
      }
    },
    []
  );

  // Real category slugs. The previous implementation called `/api/discover`,
  // which does not exist (404 on every load) and then fell back to a second
  // request for the feed - two round trips where one would do, and the first
  // one always failed.
  useEffect(() => {
    let cancelled = false;
    apiFetch<{ categories?: Array<{ name?: string; slug?: string }> }>("/api/categories")
      .then((res) => {
        if (cancelled) return;
        const list = (res.categories ?? [])
          .filter((c) => c.name && c.slug)
          .map((c) => ({ label: c.name as string, slug: c.slug as string }));
        if (list.length > 0) {
          setChips([{ label: "All", slug: "all" }, ...list]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setVideos([]);
    setLoading(true);
    cursorRef.current = undefined;
    busyRef.current = false;
    void load("initial", category);
  }, [category, load]);

  if (loading) {
    return (
      <View style={styles.root}>
        <View style={styles.searchBar}><Text style={styles.searchPlaceholder}>🔍  Search videos, creators, products</Text></View>
        <View style={styles.grid}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} width={CELL} height={CELL * 1.5} borderRadius={radius.sm} />
          ))}
        </View>
      </View>
    );
  }

  // Full-screen search overlay: tapping the search bar opens the real search
  // experience (previously the bar was decorative).
  if (searchOpen) {
    return (
      <SearchScreen
        onBack={() => setSearchOpen(false)}
        onVideoPress={(id) => {
          setSearchOpen(false);
        }}
      />
    );
  }

  return (
    <View style={styles.root}>
      {/* Search bar — opens the search screen */}
      <TouchableOpacity
        style={styles.searchBar}
        activeOpacity={0.75}
        onPress={() => setSearchOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Search videos, creators, products"
      >
        <Text style={styles.searchPlaceholder}>🔍  Search videos, creators, products</Text>
      </TouchableOpacity>

      {/* Categories */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {chips.map((chip) => (
          <TouchableOpacity
            key={chip.slug}
            style={[styles.chip, category === chip.slug && styles.chipActive]}
            onPress={() => setCategory(chip.slug)}
            activeOpacity={0.75}
          >
            <Text style={[styles.chipText, category === chip.slug && styles.chipTextActive]}>
              {chip.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Video grid */}
      {videos.length === 0 ? (
        <EmptyState icon="🎬" title="No videos found" body="Try a different category" />
      ) : (
        <FlatList
          data={videos}
          keyExtractor={(v) => v.id}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.listContent}
          onEndReached={() => {
            if (cursorRef.current && !busyRef.current) void load("append", category);
          }}
          onEndReachedThreshold={0.5}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => load("refresh", category)} tintColor={colors.accent} />
          }
          ListFooterComponent={
            paging ? <ActivityIndicator color={colors.accent} style={{ padding: 16 }} /> : null
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.cell} activeOpacity={0.85}>
              <Image source={{ uri: item.thumbnailUrl }} style={styles.thumb} resizeMode="cover" />
              <View style={styles.cellOverlay}>
                <Text style={styles.cellTitle} numberOfLines={2}>{item.title}</Text>
                <Text style={styles.cellMeta}>@{item.creator.username} · {formatCount(item.viewCount)} views</Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  searchBar: {
    marginHorizontal: spacing.lg,
    marginTop: 56,
    marginBottom: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  searchPlaceholder: { color: colors.ink3, fontSize: 15 },
  chips: { paddingHorizontal: spacing.lg, gap: 8, paddingBottom: 12 },
  chip: {
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.ink2 },
  chipTextActive: { color: colors.bg },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: spacing.lg, gap: spacing.sm },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: 32 },
  row: { gap: spacing.sm, marginBottom: spacing.sm },
  cell: { width: CELL, borderRadius: radius.sm, overflow: "hidden", backgroundColor: colors.surface },
  thumb: { width: CELL, height: CELL * 1.5 },
  cellOverlay: { padding: spacing.sm },
  cellTitle: { fontSize: 13, fontWeight: "600", color: colors.ink, lineHeight: 18 },
  cellMeta: { fontSize: 11, color: colors.ink3, marginTop: 3 },
});
