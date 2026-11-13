import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Dimensions,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { apiFetch } from "../../lib/api";
import { colors, spacing, typography } from "../../lib/tokens";
import { EmptyState } from "../../components/EmptyState";

const { width: W } = Dimensions.get("window");
const CELL = (W - 3) / 3;

interface PublicUser {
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
  isFollowing: boolean;
}

interface VideoItem { id: string; thumbnailUrl: string; }

interface Props {
  username: string;
  onBack: () => void;
}

export function PublicProfileScreen({ username, onBack }: Props) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function loadProfile(mode?: "refresh") {
    if (mode === "refresh") setRefreshing(true);
    try {
      const [userData, videoData] = await Promise.all([
        apiFetch<PublicUser>(`/api/u/${username}`),
        apiFetch<{ videos: VideoItem[] }>(`/api/videos/u/${username}?limit=30`),
      ]);
      setUser(userData);
      setIsFollowing(userData.isFollowing);
      setVideos(videoData.videos);
    } catch {
      // silent
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { void loadProfile(); }, [username]);

  async function toggleFollow() {
    if (!user || followLoading) return;
    setFollowLoading(true);
    const was = isFollowing;
    setIsFollowing(!was);
    try {
      if (was) {
        await apiFetch(`/api/follow/${user.id}`, { method: "DELETE" });
      } else {
        await apiFetch(`/api/follow`, { method: "POST", body: JSON.stringify({ creatorId: user.id }), headers: { "Content-Type": "application/json" } });
      }
    } catch {
      setIsFollowing(was);
    } finally {
      setFollowLoading(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.root}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backText}>‹ Back</Text>
        </TouchableOpacity>
        <ActivityIndicator color={colors.accent} style={{ marginTop: 80 }} />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.root}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Text style={styles.backText}>‹ Back</Text>
        </TouchableOpacity>
        <EmptyState icon="👤" title="User not found" />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <FlatList
        data={videos}
        keyExtractor={(v) => v.id}
        numColumns={3}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadProfile("refresh")} tintColor={colors.accent} />}
        ListHeaderComponent={
          <View style={styles.header}>
            {/* Back button */}
            <TouchableOpacity style={styles.backBtn} onPress={onBack}>
              <Text style={styles.backText}>‹</Text>
            </TouchableOpacity>
            {/* Avatar */}
            {user.image ? (
              <Image source={{ uri: user.image }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>
                  {(user.displayName ?? user.name ?? user.username).charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            {/* Name */}
            <View style={styles.nameRow}>
              <Text style={styles.name}>{user.displayName ?? user.name}</Text>
              {user.isVerified && <View style={styles.verifiedDot} />}
            </View>
            <Text style={styles.username}>@{user.username}</Text>
            {user.bio ? <Text style={styles.bio}>{user.bio}</Text> : null}
            {/* Stats */}
            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{user.videoCount}</Text>
                <Text style={styles.statLabel}>Videos</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{formatCount(user.followerCount)}</Text>
                <Text style={styles.statLabel}>Followers</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{formatCount(user.followingCount)}</Text>
                <Text style={styles.statLabel}>Following</Text>
              </View>
            </View>
            {/* Follow button */}
            <TouchableOpacity
              style={[styles.followBtn, isFollowing && styles.followBtnActive]}
              onPress={toggleFollow}
              disabled={followLoading}
              activeOpacity={0.8}
            >
              <Text style={[styles.followBtnText, isFollowing && styles.followBtnTextActive]}>
                {isFollowing ? "Following" : "Follow"}
              </Text>
            </TouchableOpacity>
            {/* Grid header */}
            {videos.length > 0 && (
              <View style={styles.gridDivider} />
            )}
          </View>
        }
        ListEmptyComponent={
          <EmptyState icon="🎬" title="No videos yet" body="This creator hasn't posted yet" />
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

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { alignItems: "center", paddingTop: 56, paddingBottom: 8 },
  backBtn: { position: "absolute", top: 56, left: 16, zIndex: 10, padding: 4 },
  backText: { color: colors.ink, fontSize: 28, fontWeight: "300" },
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
  followBtn: { borderWidth: 1, borderColor: "rgba(255,255,255,0.40)", borderRadius: 999, paddingHorizontal: 32, paddingVertical: 9, marginBottom: 16 },
  followBtnActive: { backgroundColor: "rgba(255,255,255,0.12)", borderColor: "transparent" },
  followBtnText: { fontSize: 15, fontWeight: "600", color: colors.ink },
  followBtnTextActive: { color: colors.ink2 },
  gridDivider: { height: 1, backgroundColor: colors.line, width: "100%", marginBottom: 1 },
  gridCell: { width: CELL, height: CELL * 1.4 },
  thumb: { width: "100%", height: "100%", backgroundColor: colors.surface },
});
