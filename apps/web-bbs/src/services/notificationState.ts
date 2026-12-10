import { ref } from "vue";
import { bbsClient } from "@/utils/sdk";

const channelName = "treble-notifications";

export const unreadNotificationCount = ref(0);

let channel: BroadcastChannel | undefined;
let refreshPromise: Promise<void> | undefined;
let accountGeneration = 0;

function notificationChannel() {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return undefined;
  channel ??= new BroadcastChannel(channelName);
  channel.onmessage = () => {
    void refreshUnreadNotificationCount();
  };
  return channel;
}

export function refreshUnreadNotificationCount() {
  if (!refreshPromise) {
    const generation = accountGeneration;
    const request = bbsClient.notification
      .countUnreadNotifications({ body: {} })
      .then((response) => {
        if (generation === accountGeneration) unreadNotificationCount.value = Number(response.count || 0);
      })
      .catch(() => undefined)
      .finally(() => {
        if (refreshPromise === request) refreshPromise = undefined;
      });
    refreshPromise = request;
  }
  return refreshPromise;
}

export function resetNotificationState() {
  accountGeneration += 1;
  refreshPromise = undefined;
  unreadNotificationCount.value = 0;
}

export function notifyNotificationRead() {
  void refreshUnreadNotificationCount();
  notificationChannel()?.postMessage({ type: "read" });
}

export function initializeNotificationState() {
  notificationChannel();
}
