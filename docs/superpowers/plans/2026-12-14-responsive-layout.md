# Responsive Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace fluid stretching with tiered, capped responsive layouts (480 / 720 / 1180 / 1280) on new branch `feat/responsive-layout` stacked off `feat/visual-refresh`; open its PR when done.

**Architecture:** Shell container widths per tier in `NuqtaApp`; `.student-grid` two-column breakpoint moves 768px → 1024px; teacher stats become fixed-column grids; desktop table/toolbar rules in one `@media (min-width:1024px)` block in `globals.css`. No DOM/behavior changes beyond class/style swaps.

**Tech Stack:** CSS custom properties + Tailwind 4 breakpoint utilities, React 19, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-responsive-layout-design.md`

## Global Constraints

- Tier caps (exact): phone max 480px; tablet (≥640) max 720px; desktop (≥1024) max 1180px; wide (≥1280 use `xl`) max 1280px. Signed-out always 480px.
- Student two-column grid breakpoint: `min-width:1024px` (was 768px).
- No local production build (user instruction); verify tsc + Vitest + ESLint; Vercel preview is the visual check.
- Logical properties only in new CSS.

## Review Focus

- 768px-wide tablet: single-column student (hero → rail → modules) must not squeeze; container 720px.
- ≥1024 teacher table full-width: many assessments must fit without cell overflow (cells truncate/wrap gracefully — `min-width:70px` cells with long names scroll the table container if needed).
- AR/RTL at desktop: grid areas + sticky rail mirror correctly.
- Toolbar nowrap at ≥1024 with help span: must not overflow at exactly 1024px (help span hidden below `md`, visible `md:inline` — at 1024 container is 1180 so it fits).

---

### Task 0: Branch + docs commit

- [ ] `git checkout -b feat/responsive-layout` (from current `feat/visual-refresh`)
- [ ] Commit spec+plan: `docs: responsive layout spec and plan`

### Task 1: Shell container tiers + globals breakpoints

**Files:**
- Modify: `src/components/NuqtaApp.tsx` (main className/style), `src/app/globals.css`

**Interfaces:**
- Shell: signed-in main gets `max-w-[480px] sm:max-w-[720px] lg:max-w-[1180px] xl:max-w-[1280px] px-4 sm:px-6`; signed-out keeps `max-w-[480px]` (replace the `style={{maxWidth: user ? undefined : 460}}` logic with conditional className).
- `globals.css`: `.student-grid` media query `min-width:768px` → `min-width:1024px`; add `@media (min-width:1024px) { body { font-size:17px } .nq-table { min-width:0 } .nq-table th,.nq-table td { padding:12px; font-size:15px } .nq-toolbar { flex-wrap:nowrap } }`.

- [ ] **Step 1:** Apply shell + globals edits.
- [ ] **Step 2:** tsc + vitest + eslint pass. Commit `feat: tiered container widths, desktop breakpoint rules`.

### Task 2: Student/teacher tier details

**Files:**
- Modify: `src/components/StudentScreen.tsx`, `src/components/TeacherScreen.tsx`

**Interfaces:**
- StudentScreen: hero count div and rail general value add `lg:text-[40px]` (hero currently `text-[34px]`, general `text-[30px]`).
- TeacherScreen stats grid: replace inline `gridTemplateColumns: repeat(auto-fit,minmax(210px,1fr))` style with classes `grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5` (keep `display:grid` via class, remove inline style object).
- TeacherScreen module tabs seg: replace `style={{flexWrap:"wrap"}}` with `style={{overflowX:"auto"}}` and add `flex-nowrap` behavior via `style={{ flexWrap: "nowrap", overflowX: "auto" }}`.

- [ ] **Step 1:** Apply edits.
- [ ] **Step 2:** tsc + vitest + eslint pass; grep confirms no `auto-fit` stat grid and no `1100px` container remain.
- [ ] **Step 3:** Commit `feat: fixed stat columns, desktop type bump, scrollable module tabs`.

### Task 3: Push + PR

- [ ] `git push -u origin feat/responsive-layout`
- [ ] `gh pr create --base feat/visual-refresh --head feat/responsive-layout --title "Responsive: tiered breakpoints, capped containers" --body "..."` — body notes stacked on #1, retarget to main after #1 merges; checklist: 375/768/1280/1440 widths, AR RTL, dark mode; verification note (no local build, Vercel preview).
- [ ] Report PR URL.
