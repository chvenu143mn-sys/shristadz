import React from "react";
import { View, Text, Image, TouchableOpacity, StyleSheet, Linking } from "react-native";
import { colors, radius, spacing } from "../../lib/tokens";
import type { FeedProduct } from "./api";

interface Props {
  product: FeedProduct;
}

export function ProductDock({ product }: Props) {
  const handlePress = () => {
    if (product.url) {
      void Linking.openURL(product.url);
    }
  };

  const displayPrice = product.price || product.mrp;

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={handlePress}
      activeOpacity={0.9}
    >
      {/* Product image */}
      {product.imageUrl ? (
        <Image source={{ uri: product.imageUrl }} style={styles.img} />
      ) : (
        <View style={[styles.img, styles.imgFallback]} />
      )}

      {/* Name + price */}
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {product.title}
        </Text>
        <Text style={styles.price}>₹{displayPrice}</Text>
      </View>

      {/* Chevron */}
      <Text style={styles.chevron}>›</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.glassFill,
    borderColor: colors.glassBorder,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
    overflow: "hidden",
  },
  img: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  imgFallback: { backgroundColor: colors.surfaceElevated },
  info: { flex: 1 },
  name: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.ink,
  },
  price: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink2,
    marginTop: 2,
  },
  chevron: {
    fontSize: 20,
    color: "rgba(255,255,255,0.70)",
  },
});
