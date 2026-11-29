const placeholderLocationValues = new Set([
  "0",
  "null",
  "undefined",
  "unknown",
  "未知",
  "内网ip",
  "局域网",
  "本地",
  "保留地址",
  "n/a",
]);

export function visibleLocationPart(value?: string): string | undefined {
  const part = value?.trim();
  if (!part || placeholderLocationValues.has(part.toLowerCase())) return undefined;
  return part;
}
