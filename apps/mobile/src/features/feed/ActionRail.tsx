import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { colors, spacing } from "../../lib/tokens";

interface ActionRailProps {
  likeCount: number;
  commentCount: number;
  saveCount: number;
  isLiked: boolean;
  isSaved: boolean;
  isMuted: boolean;
  onLike: () => void;
  onComment: () => void;
  onSave: () => void;
  onShare: () => void;
  onMuteToggle: () => void;
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function ActionRail({
  likeCount,
  commentCount,
  saveCount,
  isLiked,
  isSaved,
  isMuted,
  onLike,
  onComment,
  onSave,
  onShare,
  onMuteToggle,
}: ActionRailProps) {
  return (
    <View style={styles.rail}>
      {/* Like */}
      <TouchableOpacity style={styles.btn} onPress={onLike} activeOpacity={0.7}>
        <Text style={[styles.icon, isLiked && styles.likedIcon]}>♥</Text>
        <Text style={styles.count}>{formatCount(likeCount)}</Text>
      </TouchableOpacity>

      {/* Comment */}
      <TouchableOpacity style={styles.btn} onPress={onComment} activeOpacity={0.7}>
        <Text style={styles.icon}>💬</Text>
        <Text style={styles.count}>{formatCount(commentCount)}</Text>
      </TouchableOpacity>

      {/* Save */}
      <TouchableOpacity style={styles.btn} onPress={onSave} activeOpacity={0.7}>
        <Text style={[styles.icon, isSaved && styles.savedIcon]}>🔖</Text>
        <Text style={styles.count}>{formatCount(saveCount)}</Text>
      </TouchableOpacity>

      {/* Share */}
      <TouchableOpacity style={styles.btn} onPress={onShare} activeOpacity={0.7}>
        <Text style={styles.icon}>↗</Text>
        <Text style={styles.count}>Share</Text>
      </TouchableOpacity>

      {/* Mute */}
      <TouchableOpacity style={styles.btn} onPress={onMuteToggle} activeOpacity={0.7}>
        <Text style={styles.icon}>{isMuted ? "🔇" : "🔊"}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    alignItems: "center",
    gap: spacing.xl,
  },
  btn: {
    alignItems: "center",
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
  },
  icon: {
    fontSize: 28,
    color: colors.ink,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  likedIcon: { color: colors.like },
  savedIcon: { color: colors.ink },
  count: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
});
