import { describe, expect, it } from "vitest";
import { MAX_PHOTO_BYTES, validatePhotoData } from "./photo";

const jpeg = "data:image/jpeg;base64,aGVsbG8="; // "hello"

describe("validatePhotoData", () => {
  it("accepts a small jpeg data URL", () => {
    expect(validatePhotoData(jpeg)).toBe(jpeg);
  });
  it.each(["png", "webp"])("accepts %s", (mime) => {
    expect(validatePhotoData(`data:image/${mime};base64,aGVsbG8=`)).not.toBeNull();
  });
  it("rejects gif", () => {
    expect(validatePhotoData("data:image/gif;base64,aGVsbG8=")).toBeNull();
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
    const b64 = "A".repeat(Math.ceil((MAX_PHOTO_BYTES * 4) / 3));
    expect(validatePhotoData(`data:image/jpeg;base64,${b64}`)).not.toBeNull();
  });
  it("rejects over the decoded size limit", () => {
    const b64 = "A".repeat(Math.ceil(((MAX_PHOTO_BYTES + 3) * 4) / 3));
    expect(validatePhotoData(`data:image/jpeg;base64,${b64}`)).toBeNull();
  });
});
