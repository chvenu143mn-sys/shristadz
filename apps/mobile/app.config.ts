import { ConfigContext, ExpoConfig } from "expo/config";
import fs from "node:fs";
import path from "node:path";

/**
 * Dynamic Expo config.
 *
 * The Firebase native plugins (`@react-native-firebase/app`) and the
 * `google-services.json` / `GoogleService-Info.plist` wiring are included
 * ONLY when the corresponding credential files exist. Before Firebase setup
 * the app still builds and runs — native push is simply not registered —
 * which matches the "missing FCM credentials disable native delivery
 * gracefully" requirement.
 */

const ANDROID_GOOGLE_SERVICES = path.join(__dirname, "android", "google-services.json");
const IOS_GOOGLE_SERVICE_INFO = path.join(__dirname, "ios", "GoogleService-Info.plist");

const hasAndroidFirebase = fs.existsSync(ANDROID_GOOGLE_SERVICES);
const hasIosFirebase = fs.existsSync(IOS_GOOGLE_SERVICE_INFO);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,

  name: "Getnayi",
  slug: "getnayi-mobile",
  version: "0.1.0",
  orientation: "portrait",
  scheme: "getnayi",
  userInterfaceStyle: "dark",

  ios: {
    supportsTablet: false,
    bundleIdentifier: "com.getnayi.app",
    config: {
      usesNonExemptEncryption: false,
    },
    infoPlist: {
      UIBackgroundModes: ["remote-notification"],
    },
  },

  android: {
    package: "com.getnayi.app",
    ...(hasAndroidFirebase
      ? { googleServicesFile: ANDROID_GOOGLE_SERVICES }
      : {}),
  },

  plugins: [
    "expo-dev-client",
    "expo-video",
    [
      "expo-notifications",
      {
        color: "#E8491D",
      },
    ],
    // React Native Firebase app plugin — only when credentials exist.
    ...(hasAndroidFirebase || hasIosFirebase
      ? ["@react-native-firebase/app"]
      : []),
  ],

  extra: {
    eas: {
      projectId: process.env.EAS_PROJECT_ID ?? "5a995ca8-d41f-40fd-a02c-a808bfea1048",
    },
  },
});
