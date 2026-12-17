import {
  AdminAuthService,
  AdminRbacAccountService,
  AdminRbacAPIService,
  AdminRbacPermissionService,
  AdminRbacRoleService,
  NotificationEmailDeliveryAdminService,
  NotificationEmailTemplateAdminService,
  NotificationEmailAnnouncementAdminService,
  NotificationLarkWebhookDeliveryAdminService,
  NotificationLarkWebhookTemplateAdminService,
  NotificationRuleAdminService,
  NotificationStationAnnouncementAdminService,
  NotificationStationDeliveryAdminService,
  NotificationStationTemplateAdminService,
  NotificationTencentSMSDeliveryAdminService,
  NotificationTencentSMSTemplateAdminService,
  SchedulerDelayedTaskAdminService,
  SchedulerScheduledTaskAdminService,
  SystemConfigurationService,
} from '@bass/bff_bbs_admin-sdk-fetch/apis';
import { Configuration, ResponseError, type FetchAPI, type Middleware } from '@bass/bff_bbs_admin-sdk-fetch/runtime';
import type { TokenPair } from '@/shared/types';
import { tokenStore } from './token-store';

const prefix = import.meta.env.VITE_BBS_ADMIN_API_PREFIX || '/api/bbs-admin';
const anonymousPaths = ['/v1/admin/auth/login', '/v1/admin/auth/refresh-token'];

export function tokenPairFromResponse(tokens: {
  accessToken?: string;
  refreshToken?: string;
  accessTokenExpiresAt?: Date;
  refreshTokenExpiresAt?: Date;
  sessionExpiresAt?: Date;
}): TokenPair {
  return {
    access_token: tokens.accessToken || '',
    refresh_token: tokens.refreshToken || '',
    access_token_expires_at: tokens.accessTokenExpiresAt?.toISOString(),
    refresh_token_expires_at: tokens.refreshTokenExpiresAt?.toISOString(),
    session_expires_at: tokens.sessionExpiresAt?.toISOString(),
  };
}

function isAnonymousPath(path: string) {
  return anonymousPaths.some((endpoint) => path.endsWith(endpoint));
}

function responseMessage(payload: unknown) {
  return payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
    ? payload.message
    : '管理请求失败。';
}

class BusinessResponseError extends Error {
  constructor(message: string, readonly code: number, readonly status: number) {
    super(message);
  }
}

async function unwrapBusinessEnvelope(response: Response) {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!response.ok) throw new Error(response.statusText || '管理请求失败。');
    return response;
  }

  const payload: unknown = await response.clone().json().catch(() => undefined);
  if (!payload || typeof payload !== 'object' || !('code' in payload)) {
    if (!response.ok) throw new Error(responseMessage(payload));
    return response;
  }

  const envelope = payload as { code: number; data?: unknown };
  if (!response.ok || (envelope.code !== 0 && envelope.code !== 200)) {
    throw new BusinessResponseError(responseMessage(payload), envelope.code, response.status);
  }

  const headers = new Headers(response.headers);
  headers.set('content-type', 'application/json');
  return new Response(JSON.stringify(envelope.data ?? {}), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const businessEnvelopeMiddleware: Middleware = {
  post: async ({ response }) => unwrapBusinessEnvelope(response),
};

let authService!: AdminAuthService;

async function refreshTokens() {
  const refreshToken = tokenStore.refreshToken();
  if (!refreshToken) return undefined;
  try {
    const tokens = await authService.refreshToken({ refreshTokenReq: { refreshToken } });
    return tokenPairFromResponse(tokens);
  } catch (error) {
    if (error instanceof BusinessResponseError && (error.code === 11003 || error.code === 11020)) return undefined;
    if (error instanceof ResponseError && (error.response.status === 401 || error.response.status === 403)) return undefined;
    throw error;
  }
}

export const adminSdkFetch: FetchAPI = async (input, init) => {
  const requestUrl = input instanceof Request ? input.url : input instanceof URL ? input.toString() : input;
  const url = new URL(requestUrl, window.location.origin);
  const anonymous = isAnonymousPath(url.pathname);
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init?.headers).forEach((value, key) => headers.set(key, value));

  if (!anonymous) {
    const accessToken = await tokenStore.accessTokenFor(refreshTokens);
    if (accessToken) headers.set('authorization', `Bearer ${accessToken}`);
  }

  const request = () =>
    fetch(url, {
      ...init,
      headers,
      credentials: 'omit',
      cache: 'no-store',
    }).catch(() => {
      throw new Error('无法连接管理服务。');
    });

  let response = await request();
  if (response.status !== 401 || anonymous) return response;

  const accessToken = await tokenStore.accessTokenFor(refreshTokens, true);
  if (!accessToken) {
    tokenStore.clear();
    return response;
  }
  await response.body?.cancel();
  headers.set('authorization', `Bearer ${accessToken}`);
  response = await request();
  if (response.status === 401) tokenStore.clear();
  return response;
};

const configuration = new Configuration({
  basePath: prefix,
  fetchApi: adminSdkFetch,
  middleware: [businessEnvelopeMiddleware],
  credentials: 'omit',
});

authService = new AdminAuthService(configuration);

export const adminSdk = {
  auth: authService,
  accounts: new AdminRbacAccountService(configuration),
  apis: new AdminRbacAPIService(configuration),
  permissions: new AdminRbacPermissionService(configuration),
  roles: new AdminRbacRoleService(configuration),
  stationTemplates: new NotificationStationTemplateAdminService(configuration),
  emailTemplates: new NotificationEmailTemplateAdminService(configuration),
  tencentSMSTemplates: new NotificationTencentSMSTemplateAdminService(configuration),
  larkWebhookTemplates: new NotificationLarkWebhookTemplateAdminService(configuration),
  notificationRules: new NotificationRuleAdminService(configuration),
  stationAnnouncements: new NotificationStationAnnouncementAdminService(configuration),
  notificationEmailAnnouncements: new NotificationEmailAnnouncementAdminService(configuration),
  stationDeliveries: new NotificationStationDeliveryAdminService(configuration),
  emailDeliveries: new NotificationEmailDeliveryAdminService(configuration),
  tencentSMSDeliveries: new NotificationTencentSMSDeliveryAdminService(configuration),
  larkWebhookDeliveries: new NotificationLarkWebhookDeliveryAdminService(configuration),
  scheduledTasks: new SchedulerScheduledTaskAdminService(configuration),
  delayedTasks: new SchedulerDelayedTaskAdminService(configuration),
  systemConfiguration: new SystemConfigurationService(configuration),
};
