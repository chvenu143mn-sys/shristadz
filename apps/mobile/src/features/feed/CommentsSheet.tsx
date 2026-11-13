import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  FlatList,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
} from "react-native";
import { colors, radius, spacing, typography } from "../../lib/tokens";
import { apiFetch, apiPost } from "../../lib/api";

interface Comment {
  id: string;
  text: string;
  createdAt: string;
  user: { username: string; image: string | null };
}

interface Props {
  videoId: string;
  visible: boolean;
  onClose: () => void;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export function CommentsSheet({ videoId, visible, onClose }: Props) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    apiFetch<{ comments: Comment[] }>(`/api/videos/${videoId}/comments`)
      .then((r) => setComments(r.comments))
      .catch(() => setComments([]))
      .finally(() => setLoading(false));
  }, [visible, videoId]);

  async function postComment() {
    if (!text.trim() || posting) return;
    setPosting(true);
    try {
      const res = await apiPost<{ comment: Comment }>(
        `/api/videos/${videoId}/comments`,
        { text: text.trim() }
      );
      setComments((prev) => [res.comment, ...prev]);
      setText("");
    } catch {
      // silent
    } finally {
      setPosting(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.dismissArea} onPress={onClose} />
        <KeyboardAvoidingView
          style={styles.sheet}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* Handle bar */}
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <Text style={styles.title}>Comments</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.closeBtn}>✕</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
          ) : (
            <FlatList
              data={comments}
              keyExtractor={(c) => c.id}
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
              ListEmptyComponent={
                <Text style={styles.empty}>No comments yet. Be the first!</Text>
              }
              renderItem={({ item }) => (
                <View style={styles.commentRow}>
                  {item.user.image ? (
                    <Image source={{ uri: item.user.image }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatar, styles.avatarFallback]}>
                      <Text style={styles.avatarInitial}>
                        {item.user.username.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                  )}
                  <View style={styles.commentBody}>
                    <View style={styles.commentMeta}>
                      <Text style={styles.commentUser}>@{item.user.username}</Text>
                      <Text style={styles.commentTime}>{timeAgo(item.createdAt)}</Text>
                    </View>
                    <Text style={styles.commentText}>{item.text}</Text>
                  </View>
                </View>
              )}
            />
          )}

          {/* Input */}
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              placeholder="Add a comment…"
              placeholderTextColor="rgba(255,255,255,0.35)"
              value={text}
              onChangeText={setText}
              returnKeyType="send"
              onSubmitEditing={postComment}
              multiline={false}
            />
            <TouchableOpacity
              style={[styles.sendBtn, (!text.trim() || posting) && styles.sendBtnDisabled]}
              onPress={postComment}
              disabled={!text.trim() || posting}
            >
              <Text style={styles.sendText}>Post</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  dismissArea: { flex: 1 },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: "75%",
    minHeight: "50%",
  },
  handle: {
    width: 36,
    height: 4,
    backgroundColor: colors.lineStrong,
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 4,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
  },
  title: { ...typography.title, color: colors.ink },
  closeBtn: { color: colors.ink2, fontSize: 18 },
  empty: { color: colors.ink2, fontSize: 14, textAlign: "center", marginTop: 32 },
  commentRow: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceElevated,
  },
  avatarFallback: { justifyContent: "center", alignItems: "center" },
  avatarInitial: { color: colors.ink, fontSize: 14, fontWeight: "700" },
  commentBody: { flex: 1 },
  commentMeta: { flexDirection: "row", gap: 8, alignItems: "center", marginBottom: 2 },
  commentUser: { fontSize: 13, fontWeight: "700", color: colors.ink },
  commentTime: { fontSize: 11, color: colors.ink3 },
  commentText: { fontSize: 14, color: colors.ink2, lineHeight: 20 },
  inputRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopColor: colors.line,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    color: colors.ink,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  sendBtn: {
    backgroundColor: colors.accentCta,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  sendBtnDisabled: { opacity: 0.4 },
  sendText: { color: "#fff", fontWeight: "700", fontSize: 14 },
});
