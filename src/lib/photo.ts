export const MAX_PHOTO_BYTES = 1_500_000;

const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/;

function hasMagic(mime: string, buf: Buffer): boolean {
  if (mime === "jpeg") {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "png") {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  // webp: RIFF....WEBP
  return (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  );
}

/**
 * Validate a base64 photo data URL: canonical base64, decoded size
 * ≤ MAX_PHOTO_BYTES, and magic bytes matching the declared MIME type.
 * Returns the trimmed data URL, or null when invalid. Server-side only
 * (uses Buffer).
 */
export function validatePhotoData(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const trimmed = v.trim();
  const m = PHOTO_RE.exec(trimmed);
  if (!m) return null;
  const b64 = m[2].replace(/\s/g, "");
  if (b64.length % 4 !== 0) return null;
  const decoded = Buffer.from(b64, "base64");
  // Canonical check: re-encoding must reproduce the input exactly
  // (catches misplaced padding and other non-canonical encodings).
  if (decoded.toString("base64") !== b64) return null;
  if (decoded.length <= 0 || decoded.length > MAX_PHOTO_BYTES) return null;
  if (!hasMagic(m[1], decoded)) return null;
  return trimmed;
}
