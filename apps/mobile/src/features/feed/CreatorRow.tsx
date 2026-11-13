import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
} from "react-native";
import { colors, spacing, typography } from "../../lib/tokens";
import { apiPost, apiDelete } from "../../lib/api";
import type { FeedCreator } from "./api";

interface Props {
  creator: FeedCreator;
}

export function CreatorRow({ creator }: Props) {
  const [isFollowing, setIsFollowing] = React.useState(creator.isFollowing);
  const [loading, setLoading] = React.useState(false);

  async function toggleFollow() {
    if (loading) return;
    setLoading(true);
    const wasFollowing = isFollowing;
    setIsFollowing(!wasFollowing);
    try {
      if (wasFollowing) {
        await apiDelete(`/api/follow/${creator.id}`);
      } else {
        await apiPost(`/api/follow`, { creatorId: creator.id });
      }
    } catch {
      setIsFollowing(wasFollowing);
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.row}>
      {/* Avatar */}
      {creator.image ? (
        <Image source={{ uri: creator.image }} style={styles.avatar} />
      ) : (
        <View style={[styles.avatar, styles.avatarFallback]}>
          <Text style={styles.avatarInitial}>
            {(creator.displayName ?? creator.name ?? creator.username).charAt(0).toUpperCase()}
          </Text>
        </View>
      )}

      {/* Name + username */}
      <View style={styles.info}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {creator.displayName ?? creator.name}
          </Text>
          {creator.isVerified && <View style={styles.verifiedDot} />}
        </View>
        <Text style={styles.username} numberOfLines={1}>
          @{creator.username}
        </Text>
      </View>

      {/* Follow button */}
      <TouchableOpacity
        style={[styles.followBtn, isFollowing && styles.followBtnActive]}
        onPress={toggleFollow}
        disabled={loading}
        activeOpacity={0.75}
      >
        <Text style={styles.followText}>
          {isFollowing ? "Following" : "Follow"}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  avatarFallback: {
    justifyContent: "center",
    alignItems: "center",
  },
  avatarInitial: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "700",
  },
  info: { flex: 1 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  name: { ...typography.creatorName, color: colors.ink },
  verifiedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.verified,
  },
  username: { ...typography.creatorSub, color: colors.ink2, marginTop: 1 },
  followBtn: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.40)",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  followBtnActive: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "transparent",
  },
  followText: { color: colors.ink, fontSize: 13, fontWeight: "600" },
});
