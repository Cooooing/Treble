import { redirect } from "vike/abort";
import { restoreCurrentUser } from "@/services/sessionState";

interface ClientGuardPageContext {
  urlOriginal: string;
}

export async function guard(pageContext: ClientGuardPageContext) {
  const account = await restoreCurrentUser();
  if (account?.profile) return;
  const requestedUrl = new URL(pageContext.urlOriginal, window.location.origin);
  const pathname = requestedUrl.pathname.replace(/\/index\.pageContext\.json$/, "") || "/";
  throw redirect(`/login?next=${encodeURIComponent(`${pathname}${requestedUrl.search}`)}`);
}
