import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Dimensions,
  Image,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { apiFetch } from "../../lib/api";
import { useAuth } from "../auth/AuthContext";
import { colors, radius, spacing, typography } from "../../lib/tokens";
import { EmptyState } from "../../components/EmptyState";
import { Skeleton } from "../../components/Skeleton";

const { width: W } = Dimensions.get("window");
const CELL = (W - 3) / 3;

interface MeProfile {
  id: string;
  username: string;
  name: string;
  displayName: string | null;
  image: string | null;
  bio: string | null;
  followerCount: number;
  followingCount: number;
  videoCount: number;
  isVerified: boolean;
  role: string;
}

interface VideoItem { id: string; thumbnailUrl: string; }

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function ProfileScreen() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function load(mode?: "refresh") {
    if (mode === "refresh") setRefreshing(true);
    try {
      // `/api/me/videos` is the own-library route. The previous
      // `/api/videos/me?limit=30` does not exist (404 on every load), and the
      // Promise.all then rejected as a whole - so the profile NEVER rendered
      // and the tab always fell through to "Could not load profile".
      // allSettled so a failing library read still shows the profile header.
      const [meResult, videosResult] = await Promise.allSettled([
        apiFetch<MeProfile>("/api/me"),
        apiFetch<{ videos: VideoItem[] }>("/api/me/videos"),
      ]);
      if (meResult.status === "fulfilled") setProfile(meResult.value);
      if (videosResult.status === "fulfilled") {
        setVideos(videosResult.value.videos ?? []);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { void load(); }, []);

  if (loading) {
    return (
      <View style={styles.root}>
        <View style={styles.headerSkeleton}>
          <Skeleton width={80} height={80} borderRadius={40} />
          <Skeleton width={140} height={18} borderRadius={6} style={{ marginTop: 12 }} />
          <Skeleton width={100} height={14} borderRadius={6} style={{ marginTop: 6 }} />
        </View>
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.root}>
        <EmptyState icon="👤" title="Could not load profile" />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <FlatList
        data={videos}
        keyExtractor={(v) => v.id}
        numColumns={3}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load("refresh")} tintColor={colors.accent} />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            {/* Avatar */}
            {profile.image ? (
              <Image source={{ uri: profile.image }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>
                  {(profile.displayName ?? profile.name ?? profile.username).charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            {/* Name */}
            <View style={styles.nameRow}>
              <Text style={styles.name}>{profile.displayName ?? profile.name}</Text>
              {profile.isVerified && <View style={styles.verifiedDot} />}
            </View>
            <Text style={styles.username}>@{profile.username}</Text>
            {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
            {/* Stats */}
            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{profile.videoCount}</Text>
                <Text style={styles.statLabel}>Videos</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{formatCount(profile.followerCount)}</Text>
                <Text style={styles.statLabel}>Followers</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{formatCount(profile.followingCount)}</Text>
                <Text style={styles.statLabel}>Following</Text>
              </View>
            </View>
            {/* Edit profile button */}
            <TouchableOpacity style={styles.editBtn} activeOpacity={0.8}>
              <Text style={styles.editBtnText}>Edit Profile</Text>
            </TouchableOpacity>
            {videos.length > 0 && <View style={styles.gridDivider} />}
          </View>
        }
        ListEmptyComponent={
          <EmptyState icon="🎬" title="No videos yet" body="Your videos will appear here" />
        }
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.gridCell} activeOpacity={0.85}>
            <Image source={{ uri: item.thumbnailUrl }} style={styles.thumb} resizeMode="cover" />
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  headerSkeleton: { alignItems: "center", paddingTop: 80, gap: 4 },
  header: { alignItems: "center", paddingTop: 56, paddingBottom: 8 },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.surface, marginTop: 20 },
  avatarFallback: { justifyContent: "center", alignItems: "center" },
  avatarInitial: { color: colors.ink, fontSize: 28, fontWeight: "700" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
  name: { fontSize: 20, fontWeight: "700", color: colors.ink },
  verifiedDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.verified },
  username: { fontSize: 14, color: colors.ink2, marginTop: 2 },
  bio: { fontSize: 14, color: colors.ink2, textAlign: "center", marginTop: 8, paddingHorizontal: 32, lineHeight: 20 },
  statsRow: { flexDirection: "row", gap: 32, marginTop: 16, marginBottom: 16 },
  stat: { alignItems: "center" },
  statValue: { fontSize: 18, fontWeight: "700", color: colors.ink },
  statLabel: { fontSize: 12, color: colors.ink3, marginTop: 2 },
  editBtn: { borderWidth: 1, borderColor: "rgba(255,255,255,0.40)", borderRadius: radius.pill, paddingHorizontal: 32, paddingVertical: 9, marginBottom: 16 },
  editBtnText: { fontSize: 15, fontWeight: "600", color: colors.ink },
  gridDivider: { height: 1, backgroundColor: colors.line, width: "100%", marginBottom: 1 },
  gridCell: { width: CELL, height: CELL * 1.4 },
  thumb: { width: "100%", height: "100%", backgroundColor: colors.surface },
});
