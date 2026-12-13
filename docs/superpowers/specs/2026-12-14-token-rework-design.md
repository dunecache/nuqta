# UI token rework (Ink & Paper, rebuilt) — design

## Problem
Tokens are one flat layer (`src/app/globals.css:3-43`): raw values named by
role (`--bg`, `--mute`, `--v`/`--vb`...), no primitive scales, no
spacing/radius/shadow tokens, and `--ab` is overloaded as both absent-chip
background and generic track color. Components mix vars with hard-coded
values (56× `var(--mute)` alone).

## Design (approved direction: "Ink & Paper, rebuilt properly")

Three layers in `globals.css`; components reference semantic names only.

### Layer 0 — primitives (scheme-independent scales)
- Ink: `--ink-900:#141B2E` (text), `--ink-600:#4C5568` (muted), `--ink-400:#8B94AB`
- Blue: `--blue-700:#1D2FB4`, `--blue-600:#2438D8` (accent), `--blue-500:#3D54E8`,
  `--blue-300:#8FA2FF`, `--blue-100:#DCE2FF`, `--blue-50:#EEF1FF`
- Paper: `--paper-0:#FFFFFF`, `--paper-bg:#EDEFF5`, `--paper-dim:#DFE3EF`
- Red: `--red-600:#D92B1C`, `--red-300:#FF8A7A`, `--red-100:#FDE8E4`
- Green: `--green-600:#0F7B43`, `--green-300:#5FD08F`, `--green-100:#DFF2E4`
- Amber: `--amber-700:#7A4E00`, `--amber-300:#F2C14E`, `--amber-100:#FBEFC4`
- Grey-blue neutrals for absent/track: `--neutral-text:#596173`, `--neutral-bg:#E7EAF2`

### Layer 1 — semantics (per scheme)
Light: `--bg:var(--paper-bg)`, `--surface:var(--paper-0)`,
`--surface-2:var(--blue-50)`, `--surface-track:var(--paper-dim)`,
`--text:var(--ink-900)`, `--text-muted:var(--ink-600)`, `--border:#C9CFE0`,
`--accent:var(--blue-600)`, `--accent-on:#FFFFFF`, `--stamp:var(--red-600)`,
`--verified/--verified-bg`, `--pending/--pending-bg`,
`--missing/--missing-bg`, `--absent/--absent-bg` (from scales above).
Dark: bg `#0E1220`, surface `#171C2E`, surface-2 `#20263E`,
track `#232838`, text `#EDF0F8`, muted `#9AA6C4`, border `#2A3148`,
accent `var(--blue-300)`, accent-on `#0A0F2E`, stamp/missing `var(--red-300)`,
verified `var(--green-300)` bg `#14301F`, pending `var(--amber-300)` bg `#3A2C0C`,
missing bg `#3D1712`, absent `#AEB6CC` bg `#232838`.
Plus scales: `--radius-sm:12px`, `--radius-md:16px`, `--radius-lg:22px`
( replaces single `--radius`, mapped to lg), `--shadow-card`, `--shadow-pop`,
`--focus-ring: 0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent)`.

### Layer 2 — migration
- ALL references renamed to semantic names repo-wide (`--mute`→`--text-muted`,
  `--line`→`--border`, `--ab`→`--surface-track` except absent chips →
  `--absent-bg`, `--soft`→`--surface-2`, `--card`→`--surface`,
  `--v/--vb`→`--verified/--verified-bg`, `--p/--pb`→`--pending/--pending-bg`,
  `--m/--mb`→`--missing/--missing-bg`, `--a`→`--absent`).
  No legacy aliases kept — grep must show zero old names.
- `.nq-*` component classes switch internals to semantic vars; radius/shadow
  utilities use the new scale tokens.
- `layout.tsx` themeColor → `#2438d8`; `manifest.webmanifest` theme_color
  `#2438d8`, background_color `#edeff5`; SW cache → `nuqta-v4`.
- `tokens.test.ts` rewritten: asserts primitive hexes present, semantic
  names present, legacy names (`--mute:`, `--v:`, `--ab:`) absent, 44px
  cells, reduced-motion present.

## Non-goals
- No layout, copy, behavior, or API changes. No new spacing/font-size
  migration of Tailwind arbitrary values (scales added for radius/shadow/
  focus only). PR #1 (visual refresh) branch state: implement on top of
  `feat/visual-refresh` unless user chooses a new branch.

## Verification
Vitest (updated tokens test) + tsc + eslint green; no local build (user
instruction). Grep zero legacy token names in `src/`.
