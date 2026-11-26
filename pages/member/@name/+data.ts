import type { PageContextServer } from "vike/types";
import { ApiError, bbsClient } from "@/utils/sdk";
import { pageRequest } from "@/utils/page";
import { setPageStatus } from "../../pageStatus";

export async function data(pageContext: PageContextServer) {
  const name = pageContext.routeParams.name;
  try {
    const profile = await bbsClient.account.getProfile({ getProfileReq: { name } });
    if (!profile.profile) {
      setPageStatus(pageContext, 404);
      return { profile: undefined, articles: [], error: "该用户不存在。", pageStatus: 404 as const };
    }
    try {
      const articles = await bbsClient.article.listArticles({
        listArticlesReq: {
          query: { authorId: profile.profile.account?.id, publishStatus: "ARTICLE_PUBLISH_STATUS_PUBLISHED" },
          page: pageRequest(1, 20),
        },
      });
      return { profile: profile.profile, articles: articles.rows || [] };
    } catch (error) {
      if (error instanceof ApiError && error.status === 403)
        return { profile: profile.profile, articles: [], private: true };
      throw error;
    }
  } catch (error) {
    const isNotFound = error instanceof ApiError && (error.status === 404 || error.code === 404);
    setPageStatus(pageContext, isNotFound ? 404 : 500);
    return {
      profile: undefined,
      articles: [],
      error: isNotFound
        ? "该用户不存在或已被删除。"
        : error instanceof Error
          ? error.message
          : "个人主页暂时无法打开。",
      pageStatus: isNotFound ? (404 as const) : (500 as const),
    };
  }
}
