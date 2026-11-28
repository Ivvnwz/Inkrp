export const MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024;

const imageExtensions: Record<string, string> = {
  "image/gif": "gif",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function imageExtensionForMimeType(mimeType: string) {
  return imageExtensions[mimeType];
}

export function isValidImageUpload(mimeType: string, data: Buffer) {
  if (!imageExtensionForMimeType(mimeType) || data.length === 0 || data.length > MAX_IMAGE_UPLOAD_BYTES) {
    return false;
  }

  switch (mimeType) {
    case "image/gif":
      return data.length >= 6 && (data.toString("ascii", 0, 6) === "GIF87a" || data.toString("ascii", 0, 6) === "GIF89a");
    case "image/jpeg":
      return data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
    case "image/png":
      return data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "image/webp":
      return data.length >= 12 &&
        data.toString("ascii", 0, 4) === "RIFF" &&
        data.toString("ascii", 8, 12) === "WEBP";
    default:
      return false;
  }
}
