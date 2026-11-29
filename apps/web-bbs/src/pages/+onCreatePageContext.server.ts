import type { PageContextServer } from "vike/types";

export async function onCreatePageContext(pageContext: PageContextServer) {
  pageContext.title = process.env.VITE_GLOB_APP_TITLE;
  pageContext.user = undefined;
}
