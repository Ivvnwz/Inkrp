const developmentSecret = "development-only-change-before-production";
const placeholderSecret = "replace-with-a-long-random-secret";

export function resolveJwtSecret(secret: string | undefined, production: boolean) {
  const value = secret?.trim();
  if (production && (!value || value.length < 32 || value === placeholderSecret || value === developmentSecret)) {
    throw new Error("Set JWT_SECRET to a unique random value of at least 32 characters before starting in production.");
  }
  return value || developmentSecret;
}

export function isSafeExternalUrl(value: string) {
  if (!value || value.length > 2048) return false;
  try {
    const trimmed = value.trim();
    if (!trimmed || trimmed.startsWith("/") || trimmed.startsWith("\\")) return false;
    const hasHttpScheme = /^https?:\/\//i.test(trimmed);
    const hasOtherScheme = /^[a-z][a-z\d+.-]*:/i.test(trimmed) && !/^[^/]+:\d+(?:\/|$)/.test(trimmed);
    const url = new URL(hasHttpScheme || hasOtherScheme ? trimmed : `https://${trimmed}`);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export function isSafeProfileAssetUrl(value: string) {
  return isSafeExternalUrl(value) || /^\/api\/media\/[a-z\d]+$/i.test(value);
}

export function isSafeCssColor(value: string) {
  return (
    /^#[\da-f]{3,8}$/i.test(value) ||
    /^(?:rgb|rgba|hsl|hsla)\([\d.,%/\s+-]+\)$/i.test(value) ||
    /^[a-z]{3,20}$/i.test(value) ||
    /^linear-gradient\((?:[0-9]|[1-9]\d|[12]\d\d|3[0-5]\d|360)deg,\s*#[\da-f]{6},\s*#[\da-f]{6}\)$/i.test(value)
  );
}

export function isSafeProfileBlockStyle(config: Record<string, unknown>) {
  const background = config.backgroundColor;
  const textColor = config.textColor;
  const padding = config.padding;
  const borderRadius = config.borderRadius;
  const fontSize = config.fontSize;
  const opacity = config.opacity;
  const lineHeight = config.lineHeight;
  const letterSpacing = config.letterSpacing;
  const linkUrl = config.linkUrl;
  const linkText = config.linkText;
  return (
    (background === undefined || (typeof background === "string" && isSafeCssColor(background))) &&
    (textColor === undefined ||
      (typeof textColor === "string" && isSafeCssColor(textColor) && !/^linear-gradient\(/i.test(textColor))) &&
    (padding === undefined || (typeof padding === "number" && Number.isFinite(padding) && padding >= 0 && padding <= 40)) &&
    (borderRadius === undefined || (typeof borderRadius === "number" && Number.isFinite(borderRadius) && borderRadius >= 0 && borderRadius <= 24)) &&
    (config.align === undefined || ["left", "center", "right"].includes(String(config.align))) &&
    (config.fontFamily === undefined || ["system", "serif", "monospace"].includes(String(config.fontFamily))) &&
    (fontSize === undefined || (typeof fontSize === "number" && Number.isFinite(fontSize) && fontSize >= 12 && fontSize <= 36)) &&
    (opacity === undefined || (typeof opacity === "number" && Number.isFinite(opacity) && opacity >= 0 && opacity <= 1)) &&
    (lineHeight === undefined || (typeof lineHeight === "number" && Number.isFinite(lineHeight) && lineHeight >= 0.8 && lineHeight <= 3)) &&
    (letterSpacing === undefined || (typeof letterSpacing === "number" && Number.isFinite(letterSpacing) && letterSpacing >= -2 && letterSpacing <= 10)) &&
    (config.layerName === undefined || (typeof config.layerName === "string" && config.layerName.length <= 80)) &&
    (config.shadow === undefined || ["none", "soft", "strong"].includes(String(config.shadow))) &&
    (config.fontWeight === undefined || config.fontWeight === "normal" || config.fontWeight === "bold") &&
    (config.italic === undefined || typeof config.italic === "boolean") &&
    (config.listStyle === undefined || ["none", "unordered", "ordered"].includes(String(config.listStyle))) &&
    (linkUrl === undefined ||
      (typeof linkUrl === "string" &&
        linkUrl.length <= 2048 &&
        (linkUrl.trim() === "" || isSafeExternalUrl(linkUrl.trim())))) &&
    (linkText === undefined || (typeof linkText === "string" && linkText.length <= 256))
  );
}

export function isSafeProfileBlockLayout(config: Record<string, unknown>) {
  const bounds: Record<string, [number, number]> = {
    layoutX: [0, 100],
    layoutY: [0, 100],
    layoutWidth: [4, 100],
    layoutHeight: [2, 100],
    layoutRotation: [-180, 180],
  };
  for (const [field, [min, max]] of Object.entries(bounds)) {
    const value = config[field];
    if (value !== undefined && (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)) {
      return false;
    }
  }
  if (
    typeof config.layoutX === "number" &&
    typeof config.layoutWidth === "number" &&
    config.layoutX + config.layoutWidth > 100
  ) {
    return false;
  }
  if (
    typeof config.layoutY === "number" &&
    typeof config.layoutHeight === "number" &&
    config.layoutY + config.layoutHeight > 100
  ) {
    return false;
  }
  return (
    (config.zIndex === undefined ||
      (typeof config.zIndex === "number" && Number.isInteger(config.zIndex) && config.zIndex >= 0 && config.zIndex <= 40)) &&
    (config.layoutLocked === undefined || typeof config.layoutLocked === "boolean")
  );
}

export function isHttpOrigin(value: string) {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.origin === value
    );
  } catch {
    return false;
  }
}
