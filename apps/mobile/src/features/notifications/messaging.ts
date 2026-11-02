import {
  getMessaging,
  getToken,
  deleteToken,
  registerDeviceForRemoteMessages,
  onMessage,
  FirebaseMessagingTypes,
} from "@react-native-firebase/messaging";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { FcmDataPayload, isFcmDataPayload } from "./types";

/**
 * FCM lifecycle for the native app.
 *
 * Split per current official guidance (RNFirebase v22+ / Expo):
 * - **Token + message handling** come from React Native Firebase
 *   (`@react-native-firebase/messaging`) — this is the FCM transport.
 * - **Permission requesting/checking** comes from `expo-notifications`;
 *   RNFirebase's `requestPermission`/`hasPermission` are deprecated and
 *   are no-ops / scheduled for removal. Expo handles both iOS and Android
 *   13+ permission flows.
 *
 * The server sends DATA-ONLY messages (no `notification` block), so the app
 * renders the local notification itself (showLocalNotification). This
 * prevents double display.
 */

const messaging = getMessaging();

export type MessageHandler = (data: FcmDataPayload) => void;

export type PermissionState = "granted" | "denied" | "provisional" | "not_determined";

function toPermissionState(status: Notifications.PermissionStatus): PermissionState {
  switch (status) {
    case Notifications.PermissionStatus.GRANTED:
      return "granted";
    case Notifications.PermissionStatus.UNDETERMINED:
      return "not_determined";
    default:
      return "denied";
  }
}

export async function requestNotificationPermission(): Promise<PermissionState> {
  const req = await Notifications.requestPermissionsAsync();
  return toPermissionState(req.status);
}

export async function getNotificationPermissionStatus(): Promise<PermissionState> {
  const status = await Notifications.getPermissionsAsync();
  return toPermissionState(status.status);
}

export async function getFcmToken(): Promise<string> {
  if (Platform.OS === "ios") {
    // Required before getToken on iOS when auto-registration is off; a no-op
    // when already registered. Not deprecated (platform setup).
    await registerDeviceForRemoteMessages(messaging);
  }
  return getToken(messaging);
}

export async function deleteFcmToken(): Promise<void> {
  await deleteToken(messaging);
}

/** Subscribe to foreground messages. Returns an unsubscribe function. */
export function onForegroundMessage(handler: MessageHandler): () => void {
  return onMessage(messaging, async (remoteMessage) => {
    if (isFcmDataPayload(remoteMessage.data)) {
      handler(remoteMessage.data);
    }
  });
}

/** Display a local notification from a data-only FCM payload. */
export async function showLocalNotification(data: {
  notificationId: string;
  title: string;
  body: string;
  route: string;
}): Promise<void> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Notifications",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  await Notifications.scheduleNotificationAsync({
    content: {
      title: data.title,
      body: data.body,
      data: { notificationId: data.notificationId, route: data.route },
    },
    trigger: null,
  });
}

/** Handle a notification tap / response. */
export function onNotificationResponse(
  handler: (data: { notificationId: string; route: string }) => void
): Notifications.EventSubscription {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as {
      notificationId?: string;
      route?: string;
    };
    if (data.notificationId && data.route) {
      handler({ notificationId: data.notificationId, route: data.route });
    }
  });
}
