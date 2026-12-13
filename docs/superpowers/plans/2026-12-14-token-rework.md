# UI Token Rework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat CSS variables with a 3-layer Ink & Paper token system (primitives → semantics → usages) and migrate every reference, landing on the existing `feat/visual-refresh` branch / PR #1.

**Architecture:** `globals.css` gains primitive scales + per-scheme semantic vars; a single-pass regex rename migrates all `var(--old)` references in `src/` to semantic names; component classes keep their names, only internals change. No layout/behavior changes.

**Tech Stack:** CSS custom properties, React 19, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-token-rework-design.md`

## Global Constraints

- Semantic names (exact): `--bg`, `--surface`, `--surface-2`, `--surface-track`, `--text`, `--text-muted`, `--border`, `--accent`, `--accent-on`, `--stamp`, `--verified`, `--verified-bg`, `--pending`, `--pending-bg`, `--missing`, `--missing-bg`, `--absent`, `--absent-bg`, `--radius-sm/md/lg`, `--shadow-card/pop`, `--focus-ring`.
- Rename map (whole-token, longest-first): `--stamp-red→--stamp`, `--vb→--verified-bg`, `--pb→--pending-bg`, `--mb→--missing-bg`, `--ab→--surface-track` (except absent chip/cell → `--absent-bg`, fixed manually), `--mute→--text-muted`, `--line→--border`, `--card→--surface`, `--soft→--surface-2`, `--ink→--text`, `--on→--accent-on`, `--v→--verified`, `--p→--pending`, `--m→--missing`, `--a→--absent`, `--radius→--radius-lg`. `--bg`, `--accent`, `--font-display` unchanged.
- No legacy aliases; grep for old names in `src/` must be empty at the end.
- No local production build (user instruction). Verify: tokens test + full Vitest + tsc + eslint.

## Review Focus

- Absent chips/cells must use `--absent-bg`, not `--surface-track` (the old `--ab` overload) — checked by grep after rename.
- Dark scheme: every semantic var defined in both `:root` blocks (missing one = invisible text/border) — tokens test asserts both blocks define the semantic set.
- `color-mix` in `--focus-ring` unsupported in very old browsers → focus outline (3px solid accent) remains as fallback declaration before the box-shadow.

---

### Task 1: Rewrite tokens test (RED)

**Files:**
- Modify: `src/lib/tokens.test.ts` (rewrite)

**Interfaces:**
- Produces: assertions — primitive hexes present (`#2438D8`, `#141B2E`, `#EDEFF5`, `#D92B1C`), semantic names present (`--text-muted:`, `--surface-track:`, `--verified-bg:`, `--radius-lg:`), legacy absent (`--mute:`, `--vb:`, `--ab:`, `--stamp-red:` as definitions), both scheme blocks define `--surface` (count ≥2), `.nq-cell` 44px, reduced-motion present.

- [ ] **Step 1:** Rewrite test per Interfaces.
- [ ] **Step 2:** Run → FAIL on current CSS.
- [ ] **Step 3:** (with Task 2) — do not commit yet.

### Task 2: Token layers + rename migration

**Files:**
- Modify: `src/app/globals.css`, all `src/**/*.tsx` (rename), `src/app/layout.tsx` (themeColor `#2438d8`), `public/manifest.webmanifest` (`theme_color:#2438d8`, `background_color:#edeff5`), `public/sw.js` (`nuqta-v4`)

**Interfaces:**
- Globals `:root` (light): primitive block then semantic block exactly per spec values; dark block: semantic remaps per spec (primitives shared).
- `.nq-card` uses `border-radius:var(--radius-lg); box-shadow:var(--shadow-card)`; `.nq-modal-back` child modal shadow `var(--shadow-pop)`; `:focus-visible` keeps 3px outline + `box-shadow:var(--focus-ring)`.

- [ ] **Step 1:** Replace the two token blocks in `globals.css` with primitive+semantic layers from spec.
- [ ] **Step 2:** Single-pass python regex rename over `src/**` per Global Constraints map; then manually fix absent chip/cell backgrounds to `var(--absent-bg)` (`.nq-chip.a`, `.nq-cell.a` in globals.css).
- [ ] **Step 3:** Update themeColor/manifest/SW cache.
- [ ] **Step 4:** Verify: tokens test GREEN; `grep -rnE "var\(--(mute|vb|pb|mb|ab|soft|stamp-red)\)|--(mute|line|card|ink|on|v|p|m|a):" src/app/globals.css src/components` → empty; full Vitest + tsc + eslint pass.
- [ ] **Step 5:** Commit `feat: 3-layer Ink & Paper token system, semantic renames` and push (updates PR #1).
