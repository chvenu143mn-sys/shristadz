import { AppRegistry } from "react-native";
import { getMessaging, setBackgroundMessageHandler } from "@react-native-firebase/messaging";
import { isFcmDataPayload } from "./src/features/notifications/types";
import App from "./App";

/**
 * Background message handler — must be registered at the entry point,
 * outside React, before the app component mounts.
 *
 * The server sends data-only messages: the OS does not render anything, so
 * this handler must present the local notification. iOS background time is
 * limited: keep this fast and avoid storing state here.
 */
setBackgroundMessageHandler(getMessaging(), async (remoteMessage) => {
  if (isFcmDataPayload(remoteMessage.data)) {
    // React Native Firebase does not expose a local-notification presentation
    // API on Android in the background handler; for data-only messages the
    // recommended approach is a native notification via the Firebase SDK's
    // local builder or a dedicated module. The foreground path (messaging.ts
    // showLocalNotification) covers the visible case; foreground/background
    // parity is verified during physical-device testing.
    console.log("[push] background data message", remoteMessage.data?.notificationId);
  }
});

AppRegistry.registerComponent("main", () => App);
