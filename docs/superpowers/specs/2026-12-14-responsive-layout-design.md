# Responsive layout (tiered breakpoints) — design

## Problem
The app has exactly one layout breakpoint (student grid at 768px,
`globals.css`). Everything else stretches fluidly: the signed-in container
jumps 460px → 1100px at `md` (`NuqtaApp.tsx:93`), teacher stat cards use
`auto-fit minmax(210px,1fr)` so they widen indefinitely, text lines run long
on desktop, there is no tablet tier, and nothing caps at large widths.

## Design (approved direction: tiered breakpoints, capped containers)

Branch `feat/responsive-layout`, stacked off `feat/visual-refresh`
(PR #1 still open), own PR to `main` when done. No behavior/API/copy changes.

### Tiers

| Tier | Width | Shell container | Student | Teacher |
|---|---|---|---|---|
| Phone | <640 | max 480px | single column (hero → rail → modules) | stats 1 col (<480) / 2 col; table scrolls |
| Tablet | 640–1023 | max 720px | single column, wider cards; rail stacked | stats 2 col; toolbar wraps; table scrolls |
| Desktop | ≥1024 | max 1180px | two-column (marks + sticky 320px rail) | stats 3 col; table full-width (no scroll) |
| Wide | ≥1440 | max 1280px cap | same as desktop | stats 4 col |

- Signed-out (auth) views stay at max 480px at every tier (centered card).
- Student two-column breakpoint moves 768px → **1024px** (at 768–1023 the
  720px container would squeeze the marks column; single column reads better).
- Type bump at ≥1024: body 16px → 17px; hero/general numbers `lg:` larger.
  Nothing else scales fluidly — tiers are stepped, not stretched.

### Implementation points

- `NuqtaApp.tsx`: signed-in container classes
  `max-w-[480px] sm:max-w-[720px] lg:max-w-[1180px] xl:max-w-[1280px]`,
  signed-out fixed `max-w-[480px]`; horizontal padding `px-4 sm:px-6`.
- `globals.css`: `.student-grid` two-column media query 768px → 1024px;
  `@media (min-width:1024px)` — `.nq-table th/td` padding 12px + font-size
  15px, `.nq-table { min-width: 0 }` (full-width, no h-scroll),
  `.nq-toolbar { flex-wrap: nowrap }`, `body { font-size: 17px }`.
- `StudentScreen.tsx`: hero count + general value get `lg:text-[40px]`.
- `TeacherScreen.tsx`: stats grid replaces inline auto-fit style with
  `grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`;
  module-tabs seg gets horizontal scroll (`overflow-x:auto`, no wrap)
  instead of flex-wrap.

### Non-goals
- No app-shell/sidebar restructure, no fluid clamp scaling.
- No content, copy, i18n, or behavior changes.
- No local production build (user instruction); Vercel preview is the
  visual check (375 / 768 / 1280 / 1440 widths, AR RTL spot-check).

## Verification
Vitest + tsc + ESLint green; grep confirms no remaining `auto-fit` stat
grid or 1100px container. PR description lists preview checks.
