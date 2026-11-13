import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
  Linking,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { apiFetch } from "../../lib/api";
import { colors, radius, spacing, typography } from "../../lib/tokens";
import { EmptyState } from "../../components/EmptyState";
import { Skeleton } from "../../components/Skeleton";

interface Deal {
  id: string;
  brandName: string;
  productName: string;
  productImage: string | null;
  originalPrice: string;
  discountedPrice: string;
  discountPercent: string;
  couponCode: string | null;
  url: string;
  expiresAt: string | null;
}

export function DealsScreen() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function load(mode?: "refresh") {
    if (mode === "refresh") setRefreshing(true);
    try {
      const data = await apiFetch<{ deals: Deal[] }>("/api/deals?limit=20");
      setDeals(data.deals);
    } catch {
      setDeals([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { void load(); }, []);

  if (loading) {
    return (
      <View style={styles.root}>
        <Text style={styles.header}>🏷 Deals</Text>
        <View style={{ gap: 12, paddingHorizontal: spacing.lg }}>
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} width="100%" height={140} borderRadius={radius.md} />
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Text style={styles.header}>🏷 Deals</Text>
      <Text style={styles.subtitle}>Exclusive deals from brands</Text>
      {deals.length === 0 ? (
        <EmptyState icon="🏷" title="No deals right now" body="Check back soon for brand deals and discounts" />
      ) : (
        <FlatList
          data={deals}
          keyExtractor={(d) => d.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => load("refresh")} tintColor={colors.accent} />
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                {item.productImage && (
                  <Image source={{ uri: item.productImage }} style={styles.productImg} />
                )}
                <View style={styles.cardInfo}>
                  <View style={styles.brandRow}>
                    <Text style={styles.brandName}>{item.brandName}</Text>
                    <View style={styles.dealBadge}>
                      <Text style={styles.dealBadgeText}>DEAL</Text>
                    </View>
                  </View>
                  <Text style={styles.productName} numberOfLines={2}>{item.productName}</Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.discountedPrice}>₹{item.discountedPrice}</Text>
                    <Text style={styles.originalPrice}>₹{item.originalPrice}</Text>
                    <Text style={styles.discountPercent}>{item.discountPercent}% off</Text>
                  </View>
                </View>
              </View>

              {item.couponCode && (
                <View style={styles.couponRow}>
                  <Text style={styles.couponLabel}>Use code: </Text>
                  <View style={styles.coupon}>
                    <Text style={styles.couponCode}>{item.couponCode}</Text>
                  </View>
                </View>
              )}

              <TouchableOpacity
                style={styles.shopBtn}
                onPress={() => void Linking.openURL(item.url)}
                activeOpacity={0.85}
              >
                <Text style={styles.shopBtnText}>Shop Now</Text>
              </TouchableOpacity>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.ink,
    paddingHorizontal: spacing.lg,
    paddingTop: 56,
    paddingBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: colors.ink2,
    paddingHorizontal: spacing.lg,
    marginBottom: 16,
  },
  list: { paddingHorizontal: spacing.lg, gap: 12, paddingBottom: 32 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: 12,
  },
  cardTop: { flexDirection: "row", gap: 12 },
  productImg: { width: 72, height: 72, borderRadius: radius.sm, backgroundColor: colors.surfaceElevated },
  cardInfo: { flex: 1, gap: 4 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandName: { fontSize: 12, fontWeight: "600", color: colors.ink2 },
  dealBadge: { backgroundColor: colors.accentSoft, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  dealBadgeText: { fontSize: 10, fontWeight: "700", color: colors.accent },
  productName: { fontSize: 15, fontWeight: "600", color: colors.ink, lineHeight: 20 },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 4 },
  discountedPrice: { fontSize: 17, fontWeight: "700", color: colors.ink },
  originalPrice: { fontSize: 13, color: colors.ink3, textDecorationLine: "line-through" },
  discountPercent: { fontSize: 13, fontWeight: "600", color: colors.accent },
  couponRow: { flexDirection: "row", alignItems: "center" },
  couponLabel: { fontSize: 13, color: colors.ink2 },
  coupon: { backgroundColor: colors.surfaceElevated, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: colors.line, borderStyle: "dashed" },
  couponCode: { fontSize: 13, fontWeight: "700", color: colors.ink, letterSpacing: 0.5 },
  shopBtn: { backgroundColor: colors.accentCta, borderRadius: radius.md, height: 44, justifyContent: "center", alignItems: "center" },
  shopBtnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
});
