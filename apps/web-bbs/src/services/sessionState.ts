import { shallowRef } from "vue";
import type { RespCurrentAccount } from "@bass/bbs-sdk-fetch/models/RespCurrentAccount";
import { clearBbsTokens, hasBbsTokenState, subscribeBbsTokenEvents } from "@/services/bbsTokens";
import { ApiError, bbsClient } from "@/utils/sdk";

export const currentAccount = shallowRef<RespCurrentAccount>();

export function setCurrentAccount(account?: RespCurrentAccount) {
  if (typeof window === "undefined") return;
  currentAccount.value = account;
}

export async function restoreCurrentUser() {
  if (!hasBbsTokenState()) return undefined;
  try {
    const response = await bbsClient.account.getCurrentAccount({ body: {} });
    setCurrentAccount(response.account);
    return response.account;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      clearAuthState();
      return undefined;
    }
    throw error;
  }
}

export function clearAuthState() {
  clearBbsTokens();
  setCurrentAccount();
}

if (typeof window !== "undefined") {
  subscribeBbsTokenEvents((event) => {
    if (event === "logout") {
      setCurrentAccount();
      return;
    }
    if (event === "login") {
      setCurrentAccount();
      void restoreCurrentUser().catch(() => undefined);
    }
  });
}
