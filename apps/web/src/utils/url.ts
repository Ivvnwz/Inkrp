export function safeExternalUrl(value: string | null | undefined) {
  if (!value || value.length > 2048) return undefined;
  try {
    const trimmed = value.trim();
    if (!trimmed || trimmed.startsWith("/") || trimmed.startsWith("\\")) return undefined;
    const hasHttpScheme = /^https?:\/\//i.test(trimmed);
    const hasOtherScheme = /^[a-z][a-z\d+.-]*:/i.test(trimmed) && !/^[^/]+:\d+(?:\/|$)/.test(trimmed);
    const url = new URL(hasHttpScheme || hasOtherScheme ? trimmed : `https://${trimmed}`);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username ||
      url.password
    ) {
      return undefined;
    }
    return url.href;
  } catch {
    return undefined;
  }
}

export function safeImageUrl(value: string | null | undefined) {
  if (!value) return undefined;
  if (value.startsWith("blob:")) return value;
  return /^\/api\/media\/[a-z\d]+$/i.test(value) ? value : safeExternalUrl(value);
}

export function safeProfileBackground(value: unknown) {
  if (typeof value !== "string") return undefined;
  return (
    /^#[\da-f]{3,8}$/i.test(value) ||
    /^(?:rgb|rgba|hsl|hsla)\([\d.,%/\s+-]+\)$/i.test(value) ||
    /^[a-z]{3,20}$/i.test(value) ||
    /^linear-gradient\((?:[0-9]|[1-9]\d|[12]\d\d|3[0-5]\d|360)deg,\s*#[\da-f]{6},\s*#[\da-f]{6}\)$/i.test(value)
  ) ? value : undefined;
}
