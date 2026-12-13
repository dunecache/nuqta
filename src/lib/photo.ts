export const MAX_PHOTO_BYTES = 1_500_000;

const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/;

/**
 * Validate a base64 photo data URL (jpeg/png/webp, decoded ≤ MAX_PHOTO_BYTES).
 * Returns the trimmed data URL, or null when invalid.
 */
export function validatePhotoData(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const trimmed = v.trim();
  const m = PHOTO_RE.exec(trimmed);
  if (!m) return null;
  const b64 = m[2].replace(/\s/g, "");
  if (b64.length % 4 !== 0) return null;
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  const decoded = Math.floor((b64.length * 3) / 4) - padding;
  if (decoded <= 0 || decoded > MAX_PHOTO_BYTES) return null;
  return trimmed;
}
