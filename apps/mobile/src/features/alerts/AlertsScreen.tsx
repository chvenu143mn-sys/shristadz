import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from "react-native";
import { apiFetch, apiDelete } from "../../lib/api";
import { colors, radius, spacing, typography } from "../../lib/tokens";
import { EmptyState } from "../../components/EmptyState";

interface PriceAlert {
  id: string;
  productName: string;
  productImage: string | null;
  targetPrice: string;
  currentPrice: string;
  url: string;
}

export function AlertsScreen() {
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const data = await apiFetch<{ alerts: PriceAlert[] }>("/api/alerts");
      setAlerts(data.alerts);
    } catch {
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function confirmDelete(id: string, name: string) {
    Alert.alert(
      "Remove alert",
      `Remove price alert for "${name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            try {
              await apiDelete(`/api/alerts/${id}`);
              setAlerts((prev) => prev.filter((a) => a.id !== id));
            } catch {
              Alert.alert("Error", "Could not remove alert. Try again.");
            }
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <View style={styles.root}>
        <Text style={styles.header}>Price Alerts</Text>
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Text style={styles.header}>Price Alerts</Text>
      {alerts.length === 0 ? (
        <EmptyState
          icon="🔔"
          title="No price alerts"
          body="Set alerts on products to track price drops"
        />
      ) : (
        <FlatList
          data={alerts}
          keyExtractor={(a) => a.id}
          contentContainerStyle={{ paddingBottom: 32 }}
          renderItem={({ item }) => (
            <View style={styles.row}>
              {item.productImage ? (
                <Image source={{ uri: item.productImage }} style={styles.img} />
              ) : (
                <View style={[styles.img, styles.imgFallback]} />
              )}
              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={2}>{item.productName}</Text>
                <Text style={styles.alertPrice}>Alert at ₹{item.targetPrice}</Text>
                <Text style={styles.currentPrice}>Current: ₹{item.currentPrice}</Text>
              </View>
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => confirmDelete(item.id, item.productName)}
                activeOpacity={0.7}
              >
                <Text style={styles.deleteIcon}>🗑</Text>
              </TouchableOpacity>
            </View>
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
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
  },
  img: { width: 60, height: 60, borderRadius: radius.sm, backgroundColor: colors.surface, flexShrink: 0 },
  imgFallback: { backgroundColor: colors.surfaceElevated },
  info: { flex: 1 },
  name: { fontSize: 14, fontWeight: "600", color: colors.ink, lineHeight: 20 },
  alertPrice: { fontSize: 13, color: colors.accent, fontWeight: "600", marginTop: 3 },
  currentPrice: { fontSize: 12, color: colors.ink3, marginTop: 1 },
  deleteBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "center" },
  deleteIcon: { fontSize: 20 },
  separator: { height: 1, backgroundColor: colors.lineSoft, marginLeft: 60 + spacing.lg + spacing.md },
});
