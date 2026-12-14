# Visual Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Full visual refresh of Nuqta (paper/ink/stamp tokens, Space Grotesk display type, responsive student/teacher layouts) on branch `feat/visual-refresh`, ending in a PR to `main`. No behavior/API/i18n changes.

**Architecture:** CSS-variable design tokens in `globals.css` + `next/font` display face; `ApprovedStudent` restructured into hero/rail/main grid areas with per-module simulators extracted into the rail; teacher Board restructured around one sticky toolbar. Single DOM per surface (no duplicated markup).

**Tech Stack:** Next.js 16, React 19, Tailwind 4 utilities + existing `nq-*` classes, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-visual-refresh-design.md`

## Global Constraints

- Token values exactly as spec table (light/dark): `--bg #E9EBE0/#12141B`, `--card #FFFDF4/#1C1F29`, `--ink #1D2436/#ECEFF6`, `--mute #545C6E/#9AA3B8`, `--line #D5D2BE/#2C3042`, `--accent #2B44C9/#93A7FF`, `--stamp-red #BE241A/#FF8A7A`, verified `#12703D/#DFF2E4` + dark `#6FD6A2/#173426`, pending `#7A4E00/#FBEFC4` + dark `#F0C25C/#382C10`, `--soft #E4E7F5/#262C48`.
- Display font: `Space_Grotesk` (weights 500,700) via `next/font/google`, CSS var `--font-display`, fallback `system-ui, sans-serif`. Arabic falls back (no Arabic subset exists).
- Touch targets ≥44px (`.nq-cell` min-height 44).
- Logical CSS properties only in new CSS (no `left/right`).
- No local production build (user instruction); verify with tsc + Vitest + ESLint. Vercel build on PR is the build check.
- Stamp is decorative (`aria-hidden`), semantic color by state (red count / green ✓); no new i18n strings.

## Review Focus

- AR/RTL at 375px: grid areas + sticky rail must not overflow or mirror-break (logical props; `dir=rtl` areas auto-flip) — manual check via Vercel preview.
- Simulator independence after extraction: per-module slider state (`simVals` keyed by module id) must survive the DOM move to the rail.
- Sticky teacher toolbar vs modals: toolbar z-index below `.nq-modal-back` (z 50); toolbar sticks at `top: 0` after TopBar scrolls away.
- Display font unavailable offline (PWA): fallback stack keeps layout stable.
- Dark-mode paper-slip/stamp contrast: tokens above in both schemes.

---

### Task 0: Branch

- [ ] `git checkout -b feat/visual-refresh`
- [ ] Commit spec+plan docs: `docs: visual refresh spec and plan`

### Task 1: Tokens, display type, base CSS

**Files:**
- Modify: `src/app/globals.css`, `src/app/layout.tsx`, `public/sw.js`
- Test: `src/lib/tokens.test.ts` (new)

**Interfaces:**
- Produces CSS: updated `:root` + dark tokens (values above); `.font-display { font-family: var(--font-display), system-ui, sans-serif; }`; `.nq-field-label` (mb-1 block text-[13px] text-[var(--mute)] — as plain CSS, not Tailwind, since globals is plain CSS: `display:block;margin-bottom:4px;font-size:13px;color:var(--mute)`); `.paper-slip` (card bg + ruled gradient `repeating-linear-gradient(transparent 0 27px, var(--line) 27px 28px)`); `.nq-stamp` (inline-block, 2px solid currentColor border, border-radius 6px, padding 2px 10px, rotate -6deg, font-display, letter-spacing .04em); `.ruled-bg` (same ruled gradient at full-page scale); `.nq-cell { min-height:44px }`; sticky toolbar class `.nq-toolbar { position:sticky; top:0; z-index:20; background:var(--card); border:1px solid var(--line); border-radius:16px; padding:8px; }`; `@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }`; `.student-grid` areas: single column `"hero" "rail" "main"`; `@media (min-width:768px)`: `grid-template-columns: minmax(0,1fr) 320px; grid-template-areas: "hero rail" "main rail";` + `.student-rail { position:sticky; top:16px; align-self:start; }` + area classes `.student-hero/.student-main/.student-rail { grid-area: ... }`.
- `layout.tsx`: `const spaceGrotesk = Space_Grotesk({ subsets:["latin"], weight:["500","700"], variable:"--font-display", display:"swap" })`; add `spaceGrotesk.variable` to `<html className>`.
- `sw.js`: `CACHE = "nuqta-v3"`.

- [ ] **Step 1:** Write `tokens.test.ts` reading `src/app/globals.css`, asserting the light hexes `#E9EBE0`, `#FFFDF4`, `#2B44C9`, `#BE241A`, `#545C6E` and dark `#12141B` are present, and `.nq-cell` min-height is 44px.
- [ ] **Step 2:** Run → FAIL (old palette).
- [ ] **Step 3:** Implement token/type/CSS changes above. Keep all existing class names working (values change under them).
- [ ] **Step 4:** Run vitest + tsc → pass. Commit `feat: paper/ink/stamp tokens, Space Grotesk display type`.

### Task 2: Student layout restructure

**Files:**
- Modify: `src/components/StudentScreen.tsx` (`ApprovedStudent`), `src/components/NuqtaApp.tsx` (container width)

**Interfaces:**
- Produces: `ApprovedStudent` renders `<div className="student-grid">` with three children: hero (`.student-hero`: todo/caught-up paper-slip incl. decorative stamp + Notifications/Install/Enable-push actions row), rail (`.student-rail`: General card + one `Simulator` per eligible module), main (`.student-main`: modules heading + module cards without simulator blocks).
- Extract `function Simulator({ m, st, sim, onChange })` in the same file, rendering exactly today's simulator block (label `r-<id>`, range, result line) gated by `st.exam == null` at call site.
- Hero stamp: todo>0 → red stamp with the count; caught up → green stamp `✓`. Both `aria-hidden="true"`.
- `NuqtaApp`: signed-in container `md:max-w-[1100px]` (replace `style maxWidth unset` logic).

- [ ] **Step 1:** Restructure `ApprovedStudent` per interfaces (move General card out of the actions row into rail; remove per-card simulator blocks; hero gets `paper-slip` class + stamp span; numbers that are display type get `font-display` class: hero count, general value, module averages).
- [ ] **Step 2:** Shell width edit in `NuqtaApp.tsx`.
- [ ] **Step 3:** tsc + vitest + eslint → pass. Commit `feat: student two-column layout with paper-slip hero`.

### Task 3: Teacher toolbar, collapse, labels

**Files:**
- Modify: `src/components/TeacherScreen.tsx` (Board, ModuleManager, ModuleRow, NewAssessModal)

**Interfaces:**
- Board header row keeps: title block + Enable push button. Export + New assessment move into toolbar.
- Toolbar (`<div className="nq-toolbar">`): Review (n) primary, Nudge (n), Copy reminder, Download XLSX (anchor), + New assessment primary-outline, help span `hidden md:inline` with existing help copy. Placed directly above pending-enrollments card.
- `ModuleManager`: header row becomes `<button className="nq-btn" onClick={toggle} aria-expanded={open}>Modules ▾/▴</button>`; body (rows + create form) rendered when open; `useState(true)` default.
- `ModuleRow`: all four fields labeled — name/ar get visible `<label className="nq-field-label" htmlFor={...}>` above inputs (ids `mod-{id}-name`, `mod-{id}-name-ar`, `mod-{id}-coef`, `mod-{id}-exam`); coef/exam keep their adjacent text replaced by these labels (remove bare text nodes `coef `/`exam % `).
- `NewAssessModal`: labels gain `htmlFor` + matching input `id`s (`na-module`, `na-kind`, `na-name`, `na-max`).
- Board outer div: remove inline `maxWidth:980` style.

- [ ] **Step 1:** Implement per interfaces.
- [ ] **Step 2:** tsc + vitest + eslint → pass. Commit `feat: sticky teacher toolbar, collapsible modules, labeled rows`.

### Task 4: Auth backdrop, TopBar type, verify, PR

**Files:**
- Modify: `src/components/AuthScreen.tsx`, `src/components/bits.tsx` (TopBar wordmark `font-display`)

**Interfaces:**
- AuthScreen root div gets `ruled-bg` class + padding so the card sits on ruled paper; nothing else changes.

- [ ] **Step 1:** Apply backdrop + wordmark class.
- [ ] **Step 2:** Full check: `vitest run`, `tsc --noEmit`, `eslint .` → all clean (no build, per user).
- [ ] **Step 3:** Push branch, open PR to `main`:
  `git push -u origin feat/visual-refresh`
  `gh pr create --base main --title "Visual refresh: paper/ink/stamp design system, responsive layouts" --body "..."` summarizing tokens/type/layouts + verification note (no local build; Vercel preview check requested: 375px, 1280px, AR/RTL, dark mode).
- [ ] **Step 4:** Report PR URL.
