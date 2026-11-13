import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { colors } from "../../lib/tokens";
import type { FeedTab } from "./api";

interface Props {
  activeTab: FeedTab;
  onTabChange: (tab: FeedTab) => void;
}

export function FeedTabs({ activeTab, onTabChange }: Props) {
  return (
    <View style={styles.wrap}>
      {/* Top scrim behind tabs */}
      <View style={styles.scrim} pointerEvents="none" />
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.tab}
          onPress={() => onTabChange("following")}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "following" ? styles.tabActive : styles.tabInactive,
            ]}
          >
            Following
          </Text>
          {activeTab === "following" && <View style={styles.underline} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tab}
          onPress={() => onTabChange("for-you")}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "for-you" ? styles.tabActive : styles.tabInactive,
            ]}
          >
            For You
          </Text>
          {activeTab === "for-you" && <View style={styles.underline} />}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%" },
  scrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 80,
    backgroundColor: "rgba(0,0,0,0.30)",
  },
  row: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 24,
    paddingTop: 52,
    paddingBottom: 12,
  },
  tab: { alignItems: "center", paddingHorizontal: 4 },
  tabText: { fontWeight: "600" },
  tabActive: { fontSize: 17, fontWeight: "700", color: colors.ink },
  tabInactive: { fontSize: 16, color: "rgba(255,255,255,0.60)" },
  underline: {
    height: 2,
    width: "100%",
    backgroundColor: colors.ink,
    borderRadius: 1,
    marginTop: 3,
  },
});
