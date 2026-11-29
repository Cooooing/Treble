import { bbsClient } from "@/utils/sdk";
import { pageRequest } from "@/utils/page";

export type Data = Awaited<ReturnType<typeof data>>;

export async function data() {
  try {
    return await bbsClient.notification.listNotifications({ listNotificationsReq: { page: pageRequest(1, 30) } });
  } catch (cause) {
    return {
      rows: [],
      error: cause instanceof Error ? cause.message : "通知暂时无法加载。",
      pageStatus: 500 as const,
    };
  }
}
