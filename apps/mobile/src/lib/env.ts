import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * Central environment access for the mobile app.
 *
 * Values are read from `EXPO_PUBLIC_*` variables (inlined at bundle time by
 * Expo) with a fallback to `app.json` `extra` for local development.
 *
 * Never place secrets here: Supabase anon key is a public client key by
 * design. FCM service-account credentials never live on a device.
 */

export const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL ??
  (Constants.expoConfig?.extra as { supabaseUrl?: string } | undefined)?.supabaseUrl ??
  "";

export const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  (Constants.expoConfig?.extra as { supabaseAnonKey?: string } | undefined)?.supabaseAnonKey ??
  "";

export const PLATFORM: "ANDROID" | "IOS" = Platform.OS === "ios" ? "IOS" : "ANDROID";

export const APP_VERSION = Constants.expoConfig?.version ?? "0.0.0";

export function requireSupabaseEnv(): void {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
      "Supabase env missing. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY."
    );
  }
}
