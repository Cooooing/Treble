import { ApiError, bbsClient } from "@/utils/sdk";
import { pageRequest } from "@/utils/page";
import type { ArticleDetail } from "@bass/bbs-sdk-fetch/models/ArticleDetail";
import type { ArticleListItem } from "@bass/bbs-sdk-fetch/models/ArticleListItem";
import type { ArticlePostscript } from "@bass/bbs-sdk-fetch/models/ArticlePostscript";
import type { ListCommentThreadsResp } from "@bass/bbs-sdk-fetch/models/ListCommentThreadsResp";
import type { PageContextServer } from "vike/types";
import { setPageStatus } from "../../pageStatus";

export type Data = {
  article?: ArticleDetail;
  comments?: ListCommentThreadsResp;
  latest?: ArticleListItem[];
  hottest?: ArticleListItem[];
  postscripts?: ArticlePostscript[];
  error?: string;
  pageStatus?: 404 | 500;
};

export async function data(pageContext: PageContextServer): Promise<Data> {
  try {
    const [article, comments, latest, hottest, postscripts] = await Promise.all([
      bbsClient.article
        .getArticle({
          getArticleReq: { articleId: pageContext.routeParams.id, publishStatus: "ARTICLE_PUBLISH_STATUS_PUBLISHED" },
        })
        .then((response) => response.article),
      bbsClient.comment.listCommentThreads({
        listCommentThreadsReq: {
          articleId: pageContext.routeParams.id,
          order: "COMMENT_ORDER_HOTTEST",
          page: pageRequest(1, 20),
          replyPreviewLimit: 3,
        },
      }),
      bbsClient.article
        .listArticles({
          listArticlesReq: {
            page: pageRequest(1, 6),
            query: { order: "ARTICLE_ORDER_NEWEST" },
          },
        })
        .then((response) => response.rows || []),
      bbsClient.article
        .listArticles({
          listArticlesReq: {
            page: pageRequest(1, 6),
            query: { order: "ARTICLE_ORDER_HOTTEST" },
          },
        })
        .then((response) => response.rows || []),
      bbsClient.postscript
        .listPostscripts({ listPostscriptsReq: { articleId: pageContext.routeParams.id } })
        .then((response) => response.rows || []),
    ]);
    return { article, comments, latest, hottest, postscripts };
  } catch (cause) {
    if (cause instanceof ApiError && (cause.status === 404 || cause.code === 404)) {
      setPageStatus(pageContext, 404);
      return { error: "你访问的文章不存在或已被删除。", pageStatus: 404 };
    }
    setPageStatus(pageContext, 500);
    return { error: cause instanceof Error ? cause.message : "文章暂时无法加载。", pageStatus: 500 };
  }
}
