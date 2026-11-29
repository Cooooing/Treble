import { bbsClient } from "@/utils/sdk";
import { pageRequest } from "@/utils/page";
import type { PageContextServer } from "vike/types";
import { setPageStatus } from "../pageStatus";

export type Data = Awaited<ReturnType<typeof data>>;

export async function data(pageContext: PageContextServer) {
  try {
    const [articles, tags, domains, moonbreezes, viewHistory] = await Promise.all([
      bbsClient.article.listFollowingArticles({ listFollowingArticlesReq: { page: pageRequest(1, 15) } }),
      bbsClient.tag.listTags({ listTagsReq: { page: pageRequest(1, 12) } }),
      bbsClient.domain.listDomains({ listDomainsReq: { page: pageRequest(1, 8) } }),
      bbsClient.moonbreeze.pagePublicMoonbreezes({ pagePublicMoonbreezesReq: { size: 5 } }).catch(() => undefined),
      bbsClient.article
        .pageArticleViewHistory({ pageArticleViewHistoryReq: { page: pageRequest(1, 5) } })
        .catch(() => undefined),
    ]);
    return {
      rows: articles.rows || [],
      tags: tags.rows || [],
      domains: domains.rows || [],
      moonbreezes: moonbreezes?.rows || [],
      viewHistory: viewHistory?.rows || [],
    };
  } catch (cause) {
    setPageStatus(pageContext, 500);
    return {
      rows: [],
      tags: [],
      domains: [],
      moonbreezes: [],
      viewHistory: [],
      error: cause instanceof Error ? cause.message : "关注文章暂时无法加载。",
      pageStatus: 500 as const,
    };
  }
}
