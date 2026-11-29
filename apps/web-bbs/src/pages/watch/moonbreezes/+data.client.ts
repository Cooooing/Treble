import { bbsClient } from "@/utils/sdk";

export type Data = Awaited<ReturnType<typeof data>>;

export async function data() {
  try {
    const page = await bbsClient.moonbreeze.pageWatchingMoonbreezes({ pageWatchingMoonbreezesReq: { size: 20 } });
    return { rows: page.rows || [], nextCursor: page.nextCursor };
  } catch (cause) {
    return {
      rows: [],
      error: cause instanceof Error ? cause.message : "关注动态暂时无法加载。",
      pageStatus: 500 as const,
    };
  }
}
