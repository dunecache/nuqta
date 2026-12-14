# Nuqta visual refresh — design

## Intent

The app works and is secure, but visually generic: system font everywhere,
one flat blue, identical rounded cards, 55 scattered inline styles, a
460px student column even on desktop, 36px touch targets in the teacher
grid, and a few inputs still missing real labels. This refresh gives Nuqta
a distinctive identity rooted in its subject — **the corrected exam paper** —
and fixes the responsive/audit issues. Behavior, APIs, i18n, polling, and
PWA mechanics do not change.

## Goals

1. A named token system (color/type/spacing) replacing ad-hoc inline styles.
2. Student layout that uses ≥768px screens (two columns: marks + rail).
3. Teacher board with a sticky action toolbar, ≥44px grid cells, labeled
   ModuleRow inputs, collapsible module manager.
4. Every input labeled (visible `<label>`), icons+tooltips pattern from the
   module form extended where fields lack labels.
5. Contrast and motion hygiene: darker muted text, `prefers-reduced-motion`
   respected, focus-visible kept.
6. RTL (Arabic) must keep working: logical properties only, no left/right
   hardcoding in new CSS.

## Non-goals

- No new features, routes, or API changes.
- No behavior changes (polling intervals, wizard flow, auth flow stay).
- No icon library dependency (emoji/unicode glyphs as today).
- No local production build (user instruction; Vercel builds on push).

## Constraints

- Existing CSS-variable theming (`src/app/globals.css`) is the base; dark
  mode via `prefers-color-scheme` stays.
- Branch workflow: implement on `feat/visual-refresh`, open a PR to `main`
  when done (user instruction). Repo: github.com/dunecache/nuqta.
- New display font must degrade gracefully offline (PWA): `next/font`
  self-hosts at build time; fallback stack required.
- Arabic UI text must not depend on the Latin display face (fallback stack).

## Approaches considered

1. **Targeted polish** (keep palette, fix audit list only). Rejected by user.
2. **Layout-first restructure** (nav/toolbar only). Rejected by user.
3. **Full visual refresh (chosen):** new tokens + display type + layout
   restructure for student/teacher, identity from the exam-paper subject.

## Design system

Subject: a graded paper on a desk — paper, ink, correction stamp. The
signature element is the **paper slip**: the student's "next mark" hero and
photo-review states rendered as ruled paper with a rotated stamp. Everything
else stays quiet so the slip can be memorable.

### Color (light / dark)

| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` (Desk) | `#E9EBE0` | `#12141B` | app background, faint green-grey so cards read as paper on a desk |
| `--card` (Paper) | `#FFFDF4` | `#1C1F29` | cards/sheets |
| `--ink` | `#1D2436` | `#ECEFF6` | text |
| `--mute` | `#545C6E` | `#9AA3B8` | secondary text (darkened for contrast) |
| `--line` (Ruled) | `#D5D2BE` | `#2C3042` | borders/ruled lines |
| `--accent` (Ink Blue) | `#2B44C9` | `#93A7FF` | primary actions, links |
| `--stamp-red` | `#BE241A` | `#FF8A7A` | correction stamp, errors, missing |
| `--v/--vb` Verified | `#12703D` / `#DFF2E4` | `#6FD6A2` / `#173426` | verified |
| `--p/--pb` Pending | `#8A5A00`→`#7A4E00` / `#FBEFC4` | `#F0C25C` / `#382C10` | pending |
| `--soft` | `#E4E7F5` | `#262C48` | simulator/secondary fills |

### Type

- **Display/numbers:** `Space Grotesk` (500/700) via `next/font/google`,
  `display: swap`, variable `--font-display`. Used for: app wordmark,
  hero numbers (marks-to-submit count, general average), module averages,
  teacher stat numbers. Latin only — Arabic falls back gracefully.
- **Body/UI:** existing system stack incl. `Noto Sans Arabic` (unchanged).
- Fallback stack: `"Space Grotesk", system-ui, sans-serif` so PWA/offline
  still renders well if the font has not loaded.

### Layout

- **Student (approved):** mobile single column (rail stacks between hero
  and module list). ≥768px: two columns — left (marks list + module cards),
  right rail (general average card + per-module exam simulators stacked,
  sticky). The simulators are per-module today, so `ApprovedStudent` gets a
  modest DOM restructure: extract a `Simulator` block per module into the
  rail (state/IDs unchanged), module cards keep marks only. Container
  widened in the shell (`NuqtaApp.tsx`): signed-in `md:max-w-[1100px]`;
  teacher Board's own 980px cap removed (inherits shell width).
  ASCII: `[hero slip......][rail: general]` / `[module cards....][simulators]`
- **Teacher:** TopBar scrolls away; one sticky toolbar (`top: 0`, card
  background, z-index below modals) consolidates Review / Nudge / Copy /
  Export / New-assessment. Enable-push stays in the header (one-time
  setup); the reminder help text becomes a muted span inside the toolbar
  (hidden on small screens). Pending enrollments directly under the
  toolbar; Modules manager collapsible (button toggle, default open);
  module tabs horizontally scrollable; grid cells min-height 44px.
- **Auth:** centered card over a ruled-paper backdrop (repeating-linear-
  gradient lines in `--line` at low opacity on the page background);
  otherwise unchanged.
- **Paper slip hero (student only):** ruled-line background (existing
  `.nq-paper` gradient adapted to tokens) + a rotated stamp showing the
  count (red) or ✓ (green when caught up), semantic by state. The stamp is
  decorative (`aria-hidden`); adjacent hero text carries the meaning, so no
  i18n changes. Wizard previews and the teacher ReviewModal are unchanged
  (real photos).

### Principles

- Paper/ink/stamp only; one accent color at a time per view.
- Tabular numerals for every mark/average (existing `.tabular`).
- Touch targets ≥44px for all interactive elements.
- Every visible text/number input gets a visible `<label htmlFor>`
  association: ModuleRow all four fields (ids suffixed per module), and
  NewAssessModal labels gain `htmlFor`/`id`. The wizard's wrapping-label
  file input already associates correctly and stays.
- Motion only in response to action; `@media (prefers-reduced-motion:
  reduce)` disables transitions.

### Anti-default review (frontend-design pass)

Checked against the common generated defaults and revised: avoided
cream+serif+terracotta (chose cool desk green-grey + grotesque display +
ink blue, red reserved for stamps); avoided identical-card monotony by
making only the hero a paper slip; no eyebrow labels, numbered markers,
all-caps labels, or gradient washes added; Space Grotesk replaces the
default system-only look without a second text family for body.

## Component changes (files)

- `src/app/globals.css` — new tokens (light/dark), `--font-display`,
  `.nq-field` label pattern, `.paper-slip` hero, `.nq-stamp` chip,
  `.nq-cell` 44px, toolbar sticky class, reduced-motion block, ruled auth
  backdrop class.
- `src/app/layout.tsx` — `Space_Grotesk` via `next/font/google`, expose
  `--font-display` on `<html>`.
- `src/components/NuqtaApp.tsx` — signed-in container `md:max-w-[1100px]`.
- `src/components/StudentScreen.tsx` — `ApprovedStudent` restructure:
  extract per-module `Simulator` into a rail beside the module cards
  (single DOM; mobile stacks rail after hero).
- `src/components/TeacherScreen.tsx` — sticky toolbar consolidating the
  five actions, collapsible Modules manager (toggle button), labeled
  ModuleRow inputs (all four fields, per-module ids), NewAssessModal
  `htmlFor` labels, Board 980px cap removed, grid cells inherit 44px.
- `src/components/AuthScreen.tsx` — ruled-paper backdrop class on wrapper.
- `src/components/bits.tsx` — TopBar wordmark uses `--font-display`.
- `public/sw.js` — cache bump `nuqta-v3` (CSS/markup changed).

## Builder's calls (marked, correctable)

- Simulator moves to the rail at all widths (per-module stack); mobile
  order becomes hero → rail (general + simulators) → module cards.
- Modules manager: toggle button, default **open** (teacher's main setup
  task).
- Display font only for numbers/wordmark/headings — body text unchanged.
- Paper slip applies to the student hero only; stamp is decorative and
  semantic-colored (red count / green ✓), no new i18n strings.
- Toolbar consolidates five actions; Enable push stays in the header;
  TopBar scrolls away, toolbar sticks at `top: 0`.

## Verification

- `tsc --noEmit` clean, Vitest suite green, ESLint clean. No local
  production build (user instruction) — Vercel build on the PR is the
  build check; screenshots smoke on the Vercel preview URL by the user.
- Manual checks listed in the plan (labels visible, RTL spot-check with
  AR selected, dark mode via OS setting, 375px + 1280px widths).

## Phasing

Single PR from `feat/visual-refresh`:
1. Tokens/type/base CSS + SW bump.
2. Student two-column layout.
3. Teacher toolbar/collapse/labels.
4. Auth backdrop + TopBar type; verify; push branch; open PR.
