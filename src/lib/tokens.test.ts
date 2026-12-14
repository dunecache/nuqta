import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
const upper = css.toUpperCase();

describe("Ink & Paper token system", () => {
  it.each(["#2438D8", "#141B2E", "#EDEFF5", "#D92B1C"])(
    "primitive %s is present",
    (hex) => {
      expect(upper).toContain(hex.toUpperCase());
    }
  );
  it.each(["--text-muted:", "--surface-track:", "--verified-bg:", "--radius-lg:"])(
    "semantic token %s is defined",
    (name) => {
      expect(css).toContain(name);
    }
  );
  it.each(["--mute:", "--vb:", "--ab:", "--stamp-red:"])(
    "legacy token %s is gone",
    (name) => {
      expect(css).not.toContain(name);
    }
  );
  it("both color schemes define --surface", () => {
    const matches = css.match(/--surface:/g) ?? [];
    expect(matches.length).toBeGreaterThanOrEqual(2);
  });
  it("grid cells are at least 44px touch targets", () => {
    expect(css).toMatch(/\.nq-cell\s*\{[^}]*min-height:\s*44px/);
  });
  it("reduced-motion is respected", () => {
    expect(css).toContain("prefers-reduced-motion");
  });
});

describe("shadcn theme wiring", () => {
  it("@theme inline aliases primary to the Ink & Paper accent", () => {
    expect(css).toContain("@theme inline");
    expect(css).toContain("--color-primary: var(--accent)");
  });
  it("Button and Input keep 44px (h-11) touch targets", () => {
    const button = readFileSync(
      path.join(process.cwd(), "src/components/ui/button.tsx"),
      "utf8"
    );
    const input = readFileSync(
      path.join(process.cwd(), "src/components/ui/input.tsx"),
      "utf8"
    );
    expect(button).toContain("h-11");
    expect(input).toContain("h-11");
  });
});
