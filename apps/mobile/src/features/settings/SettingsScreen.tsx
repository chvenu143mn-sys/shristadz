import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Linking,
} from "react-native";
import { colors, spacing } from "../../lib/tokens";
import { useAuth } from "../auth/AuthContext";

interface Section {
  title: string;
  items: { label: string; onPress: () => void; danger?: boolean }[];
}

interface Props {
  onNavigateToSaved?: () => void;
  onNavigateToAlerts?: () => void;
}

export function SettingsScreen({ onNavigateToSaved, onNavigateToAlerts }: Props) {
  const { signOut } = useAuth();

  const openLink = (path: string) =>
    void Linking.openURL(`https://www.getnayi.com${path}`);

  const handleSignOut = () => {
    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void signOut() },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      "Delete account",
      "This will permanently delete your account and all your content. This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete account",
          style: "destructive",
          onPress: () => openLink("/delete-account"),
        },
      ]
    );
  };

  const sections: Section[] = [
    {
      title: "ACCOUNT",
      items: [
        { label: "Edit Profile", onPress: () => openLink("/settings/profile") },
        { label: "Change Password", onPress: () => openLink("/settings/security") },
        { label: "Notifications", onPress: () => openLink("/settings/notifications") },
      ],
    },
    {
      title: "CONTENT",
      items: [
        { label: "Saved Videos", onPress: () => onNavigateToSaved?.() },
        { label: "Price Alerts", onPress: () => onNavigateToAlerts?.() },
      ],
    },
    {
      title: "LEGAL",
      items: [
        { label: "Privacy Policy", onPress: () => openLink("/legal/privacy") },
        { label: "Terms of Service", onPress: () => openLink("/legal/terms") },
        { label: "Cookie Policy", onPress: () => openLink("/legal/cookies") },
      ],
    },
    {
      title: "ACCOUNT ACTIONS",
      items: [
        { label: "Sign Out", onPress: handleSignOut, danger: true },
        { label: "Delete Account", onPress: handleDeleteAccount, danger: true },
      ],
    },
  ];

  return (
    <View style={styles.root}>
      <Text style={styles.pageTitle}>Settings</Text>
      <ScrollView showsVerticalScrollIndicator={false}>
        {sections.map((section) => (
          <View key={section.title}>
            <Text style={styles.sectionHeader}>{section.title}</Text>
            <View style={styles.sectionBody}>
              {section.items.map((item, i) => (
                <TouchableOpacity
                  key={item.label}
                  style={[
                    styles.row,
                    i < section.items.length - 1 && styles.rowBorder,
                  ]}
                  onPress={item.onPress}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.rowLabel, item.danger && styles.rowDanger]}>
                    {item.label}
                  </Text>
                  {!item.danger && <Text style={styles.chevron}>›</Text>}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  pageTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.ink,
    paddingHorizontal: spacing.lg,
    paddingTop: 56,
    paddingBottom: spacing.lg,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.ink3,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    paddingHorizontal: spacing.lg,
    paddingTop: 20,
    paddingBottom: 6,
  },
  sectionBody: {
    backgroundColor: colors.surface,
    marginHorizontal: spacing.lg,
    borderRadius: 12,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
  },
  rowBorder: {
    borderBottomColor: colors.lineSoft,
    borderBottomWidth: 1,
  },
  rowLabel: { fontSize: 15, color: colors.ink },
  rowDanger: { color: colors.error },
  chevron: { color: colors.ink3, fontSize: 20 },
});
