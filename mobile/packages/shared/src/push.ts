import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { Platform } from "react-native";

import { t } from "./i18n";
import { appKind, supabase } from "./supabase";

// Los avisos también salen como banner con la app abierta.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const projectId = () => Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

/**
 * Asks for permission and saves this device's Expo push token for the signed-in user. Silently does nothing
 * on simulators, without permission, or before the EAS project id is set in app.json.
 */
export async function registerForPush(userId: string) {
  if (!Device.isDevice) return;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", { name: t("Avisos"), importance: Notifications.AndroidImportance.HIGH });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted" || !projectId()) return;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
    await supabase().from("push_tokens").upsert({ token, user_id: userId, platform: Platform.OS, app: appKind(), updated_at: new Date().toISOString() });
  } catch {
    // No network or no push credentials yet: notices still show inside the app.
  }
}

/** Registers the device once signed in, and opens the right screen when a notification is tapped. */
export function usePushNotifications(userId: string | undefined, onOpen: (data: Record<string, string>) => void) {
  useEffect(() => {
    if (!userId) return;
    void registerForPush(userId);
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      onOpen((response.notification.request.content.data ?? {}) as Record<string, string>);
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
}

/** Forget this device's token on sign-out so the next person using the phone does not get these notices. */
export async function unregisterPush() {
  try {
    if (!projectId() || !Device.isDevice) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
    await supabase().from("push_tokens").delete().eq("token", token);
  } catch {
    // Nothing to clean up.
  }
}
