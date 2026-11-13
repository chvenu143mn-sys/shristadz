import React from "react";
import { Text, View } from "react-native";
import { colors } from "../lib/tokens";

interface EmptyStateProps {
  icon: string;
  title: string;
  body?: string;
}

export function EmptyState({ icon, title, body }: EmptyStateProps) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 32,
        gap: 10,
        paddingVertical: 60,
      }}
    >
      <Text style={{ fontSize: 48, marginBottom: 4 }}>{icon}</Text>
      <Text
        style={{
          fontSize: 17,
          fontWeight: "600",
          color: colors.ink,
          textAlign: "center",
        }}
      >
        {title}
      </Text>
      {body ? (
        <Text
          style={{
            fontSize: 14,
            color: colors.ink2,
            textAlign: "center",
            lineHeight: 20,
          }}
        >
          {body}
        </Text>
      ) : null}
    </View>
  );
}

export default EmptyState;
