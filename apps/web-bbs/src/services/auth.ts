import { bbsClient } from "@/utils/sdk";
import { setBbsTokens } from "@/services/bbsTokens";
import { clearAuthState, restoreCurrentUser } from "@/services/sessionState";

export type PasswordResetIdentifier = { email: string; phone?: never } | { email?: never; phone: string };

export async function loginByPassword(account: string, password: string) {
  const response = await bbsClient.auth.login({
    loginReq: { type: "LOGIN_TYPE_PASSWORD", passwordCredential: { account, password } },
  });
  setBbsTokens(response);
  const currentAccount = await restoreCurrentUser();
  if (!currentAccount?.profile) throw new Error("登录状态恢复失败，请刷新页面后重试。");
}

export async function logout() {
  try {
    await bbsClient.auth.logout({ body: {} });
  } finally {
    clearAuthState();
  }
}

export async function startPasswordReset(identifier: PasswordResetIdentifier) {
  await bbsClient.auth.startPasswordReset({ startPasswordResetReq: identifier });
}

export async function completePasswordReset(
  identifier: PasswordResetIdentifier,
  code: string,
  newPassword: string,
  totpCode?: string,
) {
  await bbsClient.auth.completePasswordReset({
    completePasswordResetReq: { ...identifier, code, newPassword, totpCode: totpCode || undefined },
  });
}
