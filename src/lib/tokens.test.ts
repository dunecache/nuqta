import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");

describe("design tokens (paper/ink/stamp)", () => {
  it.each(["#E9EBE0", "#FFFDF4", "#2B44C9", "#BE241A", "#545C6E"])(
    "light token %s is present",
    (hex) => {
      expect(css.toUpperCase()).toContain(hex.toUpperCase());
    }
  );
  it("dark desk token is present", () => {
    expect(css.toUpperCase()).toContain("#12141B");
  });
  it("grid cells are at least 44px touch targets", () => {
    expect(css).toMatch(/\.nq-cell\s*\{[^}]*min-height:\s*44px/);
  });
  it("reduced-motion is respected", () => {
    expect(css).toContain("prefers-reduced-motion");
  });
});
