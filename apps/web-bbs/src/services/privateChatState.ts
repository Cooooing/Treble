import { ref } from "vue";
import { bbsClient } from "@/utils/sdk";

const channelName = "treble-private-chat";

export const unreadPrivateChatCount = ref(0);

let channel: BroadcastChannel | undefined;
let refreshPromise: Promise<void> | undefined;
let refreshAfterCurrent = false;
let accountGeneration = 0;

function privateChatChannel() {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return undefined;
  channel ??= new BroadcastChannel(channelName);
  channel.onmessage = () => void refreshUnreadPrivateChatCount();
  return channel;
}

export function refreshUnreadPrivateChatCount() {
  if (!refreshPromise) {
    const generation = accountGeneration;
    const request = bbsClient.privateChat
      .countPrivateChatUnread({ body: {} })
      .then((response) => {
        if (generation === accountGeneration) unreadPrivateChatCount.value = Number(response.count || 0);
      })
      .catch(() => undefined)
      .finally(() => {
        if (refreshPromise !== request) return;
        refreshPromise = undefined;
        if (!refreshAfterCurrent) return;
        refreshAfterCurrent = false;
        void refreshUnreadPrivateChatCount();
      });
    refreshPromise = request;
  }
  return refreshPromise;
}

export function resetPrivateChatState() {
  accountGeneration += 1;
  refreshPromise = undefined;
  refreshAfterCurrent = false;
  unreadPrivateChatCount.value = 0;
}

export function notifyPrivateChatRead() {
  refreshAfterCurrent ||= Boolean(refreshPromise);
  void refreshUnreadPrivateChatCount();
  privateChatChannel()?.postMessage({ type: "read" });
}

export function initializePrivateChatState() {
  privateChatChannel();
}
