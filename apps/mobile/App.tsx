import React, { useEffect, useRef, useState } from "react";
import { View, Text, Button, TextInput, StyleSheet } from "react-native";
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
import { upsertDeviceRegistration, revokeAllDeviceRegistrations } from "./src/features/notifications/deviceRegistration";
import { PLATFORM, APP_VERSION } from "./src/lib/env";
import { resolveNotificationRoute } from "./src/features/notifications/deepLink";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * Minimal scaffold app wiring the notification foundation:
 * session + device registration + foreground handling + tap handling.
 * This is the integration client; the full Getnayi app is not rebuilt here.
 */
export default function App() {
  const [registered, setRegistered] = useState(false);
  const [status, setStatus] = useState<string>("idle");
  const permissionInitialCheck = useRef(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(error.message);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setSigningIn(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const syncRegistration = async () => {
      const supabase = getSupabase();
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return;

      let permission = await getNotificationPermissionStatus();
      if (permission === "not_determined" && !permissionInitialCheck.current) {
        permissionInitialCheck.current = true;
        permission = await requestNotificationPermission();
      }

      const token = await getFcmToken();
      if (!token) return;
      await upsertDeviceRegistration({
        platform: PLATFORM,
        token,
        appVersion: APP_VERSION,
        permissionState: permission,
      });
      if (!cancelled) setRegistered(true);
    };

    void syncRegistration();

    const unsubForeground = onForegroundMessage(async (data) => {
      await showLocalNotification({
        notificationId: data.notificationId,
        title: data.title,
        body: data.body,
        route: data.route,
      });
      if (!cancelled) setStatus(`received: ${data.type}`);
    });

    const unsubTap = onNotificationResponse((data) => {
      const target = resolveNotificationRoute(data.route);
      if (!cancelled) setStatus(`open → ${target.screen}`);
    });

    const unsubAuth = getSupabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        void revokeAllDeviceRegistrations().catch(() => {});
        if (!cancelled) setRegistered(false);
      } else if (event === "SIGNED_IN") {
        void syncRegistration();
      }
    });

    return () => {
      cancelled = true;
      unsubForeground();
      unsubTap.remove();
      unsubAuth.data.subscription.unsubscribe();
    };
  }, []);

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Getnayi — push foundation</Text>
      <Text style={styles.body}>Device registration: {registered ? "registered" : "pending"}</Text>
      <Text style={styles.body}>Status: {status}</Text>
      {!registered && (
        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#7a7f8c"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#7a7f8c"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <Button title={signingIn ? "Signing in…" : "Sign in"} disabled={signingIn || !email || !password} onPress={handleSignIn} />
          {authError && <Text style={styles.error}>{authError}</Text>}
        </View>
      )}
      <Button title="Sign out (test revoke)" onPress={() => void getSupabase().auth.signOut()} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "#000" },
  title: { color: "#fff", fontSize: 18, fontWeight: "700", marginBottom: 12 },
  body: { color: "#D7D9DE", marginVertical: 4 },
  form: { gap: 10, marginVertical: 16 },
  input: {
    backgroundColor: "#111318",
    borderColor: "#2a2d36",
    borderWidth: 1,
    borderRadius: 12,
    color: "#fff",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  error: { color: "#FE2C55", fontSize: 13, marginTop: 4 },
});
