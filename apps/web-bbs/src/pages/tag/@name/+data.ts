import { bbsClient } from "@/utils/sdk";
import { pageRequest } from "@/utils/page";
import type { ArticleListItem } from "@bass/bbs-sdk-fetch/models/ArticleListItem";
import type { RespDomain } from "@bass/bbs-sdk-fetch/models/RespDomain";
import type { RespTag } from "@bass/bbs-sdk-fetch/models/RespTag";
import type { PageContextServer } from "vike/types";
import { setPageStatus } from "../../pageStatus";

export type Data = {
  tag?: RespTag;
  articles: ArticleListItem[];
  tags: RespTag[];
  domains: RespDomain[];
  error?: string;
  pageStatus?: 404 | 500;
};

export async function data(pageContext: PageContextServer): Promise<Data> {
  try {
    const tag = (
      await bbsClient.tag.listTags({
        listTagsReq: { query: { name: pageContext.routeParams.name }, page: pageRequest(1, 1) },
      })
    ).rows?.[0];
    if (!tag) {
      setPageStatus(pageContext, 404);
      return { articles: [], tags: [], domains: [], error: "你访问的标签不存在或已被删除。", pageStatus: 404 };
    }
    const [articles, tags, domains] = await Promise.all([
      bbsClient.article.listArticles({
        listArticlesReq: {
          query: { tagId: tag.id, publishStatus: "ARTICLE_PUBLISH_STATUS_PUBLISHED" },
          page: pageRequest(1, 15),
        },
      }),
      bbsClient.tag.listTags({ listTagsReq: { page: pageRequest(1, 100) } }),
      bbsClient.domain.listDomains({ listDomainsReq: { page: pageRequest(1, 100) } }),
    ]);
    return { tag, articles: articles.rows || [], tags: tags.rows || [], domains: domains.rows || [] };
  } catch (cause) {
    setPageStatus(pageContext, 500);
    return {
      articles: [],
      tags: [],
      domains: [],
      error: cause instanceof Error ? cause.message : "标签暂时无法加载。",
      pageStatus: 500,
    };
  }
}
