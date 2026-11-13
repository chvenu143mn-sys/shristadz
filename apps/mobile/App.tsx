/**
 * Getnayi — Android/iOS app entry point.
 *
 * Wires:
 * - Expo notification handler (foreground display)
 * - FCM device registration (from existing notifications foundation)
 * - AuthProvider → RootNavigator (auth gate + main tabs)
 * - Black StatusBar
 */
import React, { useEffect, useRef } from "react";
import { Platform, StatusBar, View, StyleSheet } from "react-native";
import * as Notifications from "expo-notifications";
import { getSupabase } from "./src/lib/supabase";
import {
  getFcmToken,
  getNotificationPermissionStatus,
  onForegroundMessage,
  onNotificationResponse,
  requestNotificationPermission,
  showLocalNotification,
} from "./src/features/notifications/messaging";
import {
  upsertDeviceRegistration,
  revokeAllDeviceRegistrations,
} from "./src/features/notifications/deviceRegistration";
import { PLATFORM, APP_VERSION } from "./src/lib/env";
import { resolveNotificationRoute } from "./src/features/notifications/deepLink";
import { RootNavigator } from "./src/navigation/RootNavigator";

// Set foreground notification handler before rendering
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export default function App() {
  const permissionInitialCheck = useRef(false);

  useEffect(() => {
    const supabase = getSupabase();
    let cancelled = false;

    async function syncRegistration() {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return;

      let permission = await getNotificationPermissionStatus();
      if (permission === "not_determined" && !permissionInitialCheck.current) {
        permissionInitialCheck.current = true;
        permission = await requestNotificationPermission();
      }

      const token = await getFcmToken().catch(() => null);
      if (!token) return;

      await upsertDeviceRegistration({
        platform: PLATFORM,
        token,
        appVersion: APP_VERSION,
        permissionState: permission,
      });
    }

    void syncRegistration();

    // Foreground messages → show local notification
    const unsubForeground = onForegroundMessage(async (data) => {
      await showLocalNotification({
        notificationId: data.notificationId,
        title: data.title,
        body: data.body,
        route: data.route,
      });
    });

    // Notification tap → resolve route
    const unsubTap = onNotificationResponse((data) => {
      resolveNotificationRoute(data.route);
      // Deep-link navigation can be wired here via a global navigation ref
    });

    // Auth state → sync registration on sign-in, revoke on sign-out
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        void revokeAllDeviceRegistrations().catch(() => {});
      } else if (event === "SIGNED_IN") {
        void syncRegistration();
      }
    });

    return () => {
      cancelled = true;
      unsubForeground();
      unsubTap.remove();
      authListener.subscription.unsubscribe();
    };
  }, []);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" translucent={false} />
      <RootNavigator />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000000" },
});
