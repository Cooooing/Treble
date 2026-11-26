import { bbsClient } from "@/utils/sdk";
import { pageRequest } from "@/utils/page";
import type { ArticleListItem } from "@bass/bbs-sdk-fetch/models/ArticleListItem";
import type { RespDomain } from "@bass/bbs-sdk-fetch/models/RespDomain";
import type { RespTag } from "@bass/bbs-sdk-fetch/models/RespTag";
import type { PageContextServer } from "vike/types";
import { setPageStatus } from "../../pageStatus";

export type Data = {
  domain?: RespDomain;
  articles: ArticleListItem[];
  domainTags: RespTag[];
  sidebarTags: RespTag[];
  domains: RespDomain[];
  error?: string;
  pageStatus?: 404 | 500;
};

export async function data(pageContext: PageContextServer): Promise<Data> {
  try {
    const domain = (
      await bbsClient.domain.listDomains({
        listDomainsReq: { query: { code: pageContext.routeParams.id }, page: pageRequest(1, 1) },
      })
    ).rows?.[0];

    if (!domain) {
      setPageStatus(pageContext, 404);
      return {
        articles: [],
        domainTags: [],
        sidebarTags: [],
        domains: [],
        error: "你访问的领域不存在或已被删除。",
        pageStatus: 404,
      };
    }

    const [articles, domainTags, sidebarTags, domains] = await Promise.all([
      bbsClient.article.listArticles({
        listArticlesReq: {
          query: { domainId: domain.id, publishStatus: "ARTICLE_PUBLISH_STATUS_PUBLISHED" },
          page: pageRequest(1, 15),
        },
      }),
      bbsClient.tag.listTags({ listTagsReq: { query: { domainId: domain.id }, page: pageRequest(1, 100) } }),
      bbsClient.tag.listTags({ listTagsReq: { page: pageRequest(1, 100) } }),
      bbsClient.domain.listDomains({ listDomainsReq: { page: pageRequest(1, 100) } }),
    ]);

    return {
      domain,
      articles: articles.rows || [],
      domainTags: domainTags.rows || [],
      sidebarTags: sidebarTags.rows || [],
      domains: domains.rows || [],
    };
  } catch (cause) {
    setPageStatus(pageContext, 500);
    return {
      articles: [],
      domainTags: [],
      sidebarTags: [],
      domains: [],
      error: cause instanceof Error ? cause.message : "领域暂时无法加载。",
      pageStatus: 500,
    };
  }
}
