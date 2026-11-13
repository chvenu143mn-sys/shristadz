import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { apiFetch, apiPost } from "../../lib/api";
import { colors, radius, spacing, typography } from "../../lib/tokens";
import { EmptyState } from "../../components/EmptyState";

interface NotificationItem {
  id: string;
  type: string;
  actorName: string;
  actorImage: string | null;
  text: string;
  createdAt: string;
  isRead: boolean;
  route: string;
}

interface NotiPage {
  notifications: NotificationItem[];
  nextCursor?: string;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function ActivityScreen() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [paging, setPaging] = useState(false);
  const cursorRef = useRef<string | undefined>(undefined);
  const busyRef = useRef(false);

  async function load(mode: "initial" | "refresh" | "append") {
    if (busyRef.current) return;
    busyRef.current = true;
    if (mode === "refresh") setRefreshing(true);
    if (mode === "append") setPaging(true);
    try {
      const cursor = mode === "append" ? cursorRef.current : undefined;
      const params = new URLSearchParams({ limit: "20" });
      if (cursor) params.set("cursor", cursor);
      const data = await apiFetch<NotiPage>(`/api/notifications?${params}`);
      cursorRef.current = data.nextCursor;
      setItems((prev) =>
        mode === "append" ? [...prev, ...data.notifications] : data.notifications
      );
    } catch {
      // silent — show empty state
    } finally {
      busyRef.current = false;
      setLoading(false);
      setRefreshing(false);
      setPaging(false);
    }
  }

  useEffect(() => { void load("initial"); }, []);

  async function markRead(id: string) {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      await apiPost(`/api/notifications/${id}/read`, {});
    } catch {
      // silent
    }
  }

  if (loading) {
    return (
      <View style={styles.root}>
        <Text style={styles.header}>Activity</Text>
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Text style={styles.header}>Activity</Text>
      {items.length === 0 ? (
        <EmptyState
          icon="🔔"
          title="No activity yet"
          body="Likes, comments and follows appear here"
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          onEndReached={() => {
            if (cursorRef.current && !busyRef.current) void load("append");
          }}
          onEndReachedThreshold={0.5}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load("refresh")}
              tintColor={colors.accent}
            />
          }
          ListFooterComponent={
            paging ? <ActivityIndicator color={colors.accent} style={{ padding: 16 }} /> : null
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.row, !item.isRead && styles.rowUnread]}
              onPress={() => markRead(item.id)}
              activeOpacity={0.7}
            >
              {item.actorImage ? (
                <Image source={{ uri: item.actorImage }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Text style={styles.avatarInitial}>
                    {item.actorName.charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={styles.body}>
                <Text style={styles.text} numberOfLines={2}>
                  <Text style={styles.actor}>{item.actorName}</Text>
                  {" "}
                  {item.text}
                </Text>
                <Text style={styles.time}>{timeAgo(item.createdAt)}</Text>
              </View>
              {!item.isRead && <View style={styles.unreadDot} />}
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderBottomColor: colors.lineSoft,
    borderBottomWidth: 1,
  },
  rowUnread: { backgroundColor: "rgba(232,73,29,0.05)" },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, flexShrink: 0 },
  avatarFallback: { justifyContent: "center", alignItems: "center" },
  avatarInitial: { color: colors.ink, fontSize: 16, fontWeight: "700" },
  body: { flex: 1 },
  text: { fontSize: 14, color: colors.ink2, lineHeight: 20 },
  actor: { fontWeight: "700", color: colors.ink },
  time: { fontSize: 11, color: colors.ink3, marginTop: 3 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, flexShrink: 0 },
});
