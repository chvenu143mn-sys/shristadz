import { AppRegistry } from "react-native";
import { getMessaging, setBackgroundMessageHandler } from "@react-native-firebase/messaging";
import { isFcmDataPayload } from "./src/features/notifications/types";
import { showLocalNotification } from "./src/features/notifications/messaging";
import App from "./App";

/**
 * Background message handler — registered at the entry point, outside React,
 * before the app component mounts.
 *
 * The server sends data-only messages (`schemaVersion: "1"`, no `notification`
 * block), so the OS renders nothing on its own: this handler must present the
 * local notification. This is what makes pushes visible while the app is in
 * the background or fully terminated (Android headless JS).
 *
 * Keep it fast: iOS background time is limited; do not touch React state here.
 */
setBackgroundMessageHandler(getMessaging(), async (remoteMessage) => {
  if (isFcmDataPayload(remoteMessage.data)) {
    await showLocalNotification({
      notificationId: remoteMessage.data.notificationId,
      title: remoteMessage.data.title,
      body: remoteMessage.data.body,
      route: remoteMessage.data.route,
    });
  }
});

AppRegistry.registerComponent("main", () => App);
