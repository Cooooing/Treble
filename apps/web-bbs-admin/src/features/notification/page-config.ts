import type { TableColumn, DateRange } from "@vean/ui";

export interface NotificationPageResult<Row = unknown> {
  rows?: Row[];
  page?: { total?: string | number };
}

export type PageRequest = { page: { page: string; size: string } };

export type RulePageRequest = PageRequest & {
  notificationType?: string;
  language?: string;
  enabled?: boolean;
};

export interface RulePageConfig {
  page(request: RulePageRequest): Promise<NotificationPageResult>;
  update(id: string, enabled: boolean): Promise<unknown>;
}

export type TemplatePageRequest = PageRequest & {
  notificationType?: string;
  language?: string;
};

export type TemplateVersionPageRequest = PageRequest & { ruleId: string };

export interface TemplateFieldConfig {
  key: string;
  label: string;
  multiline?: boolean;
  lines?: boolean;
  preview?: boolean;
}

export interface TemplatePageConfig {
  channel: "station" | "email" | "tencent_sms" | "lark_webhook";
  fields: TemplateFieldConfig[];
  page(request: TemplatePageRequest): Promise<NotificationPageResult>;
  update(ruleId: string, values: Record<string, string>): Promise<unknown>;
  pageVersions(request: TemplateVersionPageRequest): Promise<NotificationPageResult>;
  previewMode(field: string): "text" | "markdown" | "html";
}

export type DeliveryFilter = {
  key: "receiverId" | "eventId" | "batchId" | "notificationType" | "status" | "createdAt";
  label: string;
  type: "text" | "status" | "date";
};

export type DeliveryFilterValues = {
  receiverId: string;
  eventId: string;
  batchId: string;
  notificationType: string;
  status: string;
  createdAt: DateRange;
};

export type DeliveryPageRequest = PageRequest & {
  receiverId?: string;
  eventId?: string;
  batchId?: string;
  notificationType?: string;
  status?: string;
  createdAfter?: Date;
  createdBefore?: Date;
};

export interface DeliveryColumnHelpers {
  t(key: string): string;
  formatTime(value?: Date): string;
  contentColumn(
    label: string,
    key: string,
    mode?: "text" | "markdown" | "html",
    format?: (row: Record<string, unknown>) => string,
  ): TableColumn<any>;
  basicColumn(key: string, label: string, size?: number): TableColumn<any>;
}

export interface DeliveryPageConfig {
  filters: DeliveryFilter[];
  page(request: DeliveryPageRequest): Promise<NotificationPageResult>;
  buildRequest(page: PageRequest, filters: DeliveryFilterValues): DeliveryPageRequest;
  columns(helpers: DeliveryColumnHelpers): TableColumn<any>[];
}

export type AnnouncementFilterValues = {
  title: string;
  audience: "__all__" | "global" | "selected";
  scheduledAt: DateRange;
  createdAt: DateRange;
};

export type AnnouncementCreateValues = {
  isGlobal: boolean;
  userIds: string[];
  scheduledAt?: Date;
  fields: Record<string, string>;
};

export interface AnnouncementFieldConfig {
  key: string;
  label: string;
  multiline?: boolean;
  rows?: number;
}

export interface AnnouncementPageConfig {
  titleKey: "title" | "subject";
  bodyKey: "content" | "htmlBody";
  titleLabel: string;
  bodyLabel: string;
  createTitle: string;
  createdMessage: string;
  previewMode: "markdown" | "html";
  audienceChannel: "station" | "email";
  fields: AnnouncementFieldConfig[];
  page(page: PageRequest, filters: AnnouncementFilterValues): Promise<NotificationPageResult>;
  create(values: AnnouncementCreateValues): Promise<unknown>;
}

export function notificationDateRange(range: DateRange) {
  const toDate = (value: DateRange["start"]) => {
    if (!value) return undefined;
    if (value instanceof Date) return value;
    const date = new Date(value.date);
    if (value.time) {
      date.setHours(value.time.getHours(), value.time.getMinutes(), value.time.getSeconds(), value.time.getMilliseconds());
    }
    return date;
  };
  return { start: toDate(range.start), end: toDate(range.end) };
}
