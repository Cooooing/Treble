import { bbsClient } from "@/utils/sdk";
import { pageRequest } from "@/utils/page";
import type { PageContextServer } from "vike/types";
import { setPageStatus } from "../pageStatus";

export type Data = Awaited<ReturnType<typeof data>>;

export async function data(pageContext: PageContextServer) {
  try {
    const [domains, tags] = await Promise.all([
      bbsClient.domain.listDomains({ listDomainsReq: { page: pageRequest(1, 100) } }),
      bbsClient.tag.listTags({ listTagsReq: { page: pageRequest(1, 100) } }),
    ]);
    return { rows: domains.rows || [], tags: tags.rows || [] };
  } catch (cause) {
    setPageStatus(pageContext, 500);
    return {
      rows: [],
      tags: [],
      error: cause instanceof Error ? cause.message : "领域暂时无法加载。",
      pageStatus: 500 as const,
    };
  }
}
