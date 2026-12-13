import { describe, expect, it } from "vitest";
import { MAX_PHOTO_BYTES, validatePhotoData } from "./photo";

function dataUrl(mime: string, bytes: Buffer) {
  return `data:image/${mime};base64,${bytes.toString("base64")}`;
}
function jpegBytes(size: number) {
  const b = Buffer.alloc(size, 0x41);
  b[0] = 0xff;
  b[1] = 0xd8;
  b[2] = 0xff;
  b[3] = 0xe0;
  return b;
}
const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const webpBytes = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.from([0, 0, 0, 0]),
  Buffer.from("WEBP"),
  Buffer.from([1, 2]),
]);

describe("validatePhotoData", () => {
  it("accepts a small jpeg with real magic bytes", () => {
    const url = dataUrl("jpeg", jpegBytes(16));
    expect(validatePhotoData(url)).toBe(url);
  });
  it.each([
    ["png", pngBytes],
    ["webp", webpBytes],
  ])("accepts %s with real magic bytes", (mime, bytes) => {
    expect(validatePhotoData(dataUrl(mime, bytes))).not.toBeNull();
  });
  it("rejects base64 that decodes to non-image bytes (fake photo)", () => {
    expect(validatePhotoData("data:image/jpeg;base64,aGVsbG8=")).toBeNull();
  });
  it("rejects mismatched magic bytes for the declared mime", () => {
    expect(validatePhotoData(dataUrl("png", jpegBytes(16)))).toBeNull();
  });
  it("rejects misplaced base64 padding", () => {
    expect(validatePhotoData("data:image/jpeg;base64,====AAAA")).toBeNull();
  });
  it("rejects gif", () => {
    expect(validatePhotoData(dataUrl("gif", jpegBytes(16)))).toBeNull();
  });
  it("rejects non-image and plain strings", () => {
    expect(validatePhotoData("data:text/html;base64,aGVsbG8=")).toBeNull();
    expect(validatePhotoData("hello")).toBeNull();
  });
  it("rejects invalid base64 length", () => {
    expect(validatePhotoData("data:image/jpeg;base64,aGVsbG8")).toBeNull();
  });
  it("rejects non-strings", () => {
    expect(validatePhotoData(null)).toBeNull();
    expect(validatePhotoData(42)).toBeNull();
    expect(validatePhotoData(undefined)).toBeNull();
  });
  it("accepts exactly at the decoded size limit", () => {
    expect(validatePhotoData(dataUrl("jpeg", jpegBytes(MAX_PHOTO_BYTES)))).not.toBeNull();
  });
  it("rejects over the decoded size limit", () => {
    expect(validatePhotoData(dataUrl("jpeg", jpegBytes(MAX_PHOTO_BYTES + 1)))).toBeNull();
  });
});
