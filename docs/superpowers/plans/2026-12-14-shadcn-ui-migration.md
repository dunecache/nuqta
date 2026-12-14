# shadcn/ui Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace hand-rolled `.nq-*` CSS with shadcn/ui primitives (radix/nova/lucide) themed by the existing Ink & Paper tokens, on stacked branch `feat/shadcn-ui`; open its PR when done.

**Architecture:** `shadcn init/add` generates `src/components/ui/*` + `src/lib/utils.ts` (cn); a `@theme inline` alias block maps shadcn color utilities onto current semantic vars (no rename churn, media-based dark preserved); screens swap tags component-by-component preserving state/handlers/copy; bespoke CSS (paper, stamp, pin pad, dropzone, status cells, student grid/toolbar, table sticky column) stays.

**Tech Stack:** Next 16, React 19, Tailwind v4, shadcn/ui (radix), sonner, lucide-react, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-shadcn-ui-migration-design.md`

## Global Constraints

- pnpm only (`env -u LD_PRELOAD pnpm dlx shadcn@latest …` on Termux); no local production build (user instruction) — verify Vitest + tsc + ESLint, Vercel preview is the visual check.
- No behavior/API/copy/i18n changes; status glyphs ✓◔!✕– and all strings unchanged.
- Dark stays `@media (prefers-color-scheme: dark)`; no `.dark` class, no `@custom-variant`, no theme toggle.
- Touch targets: Button/Input/Select default heights `h-11` (44px), not stock `h-9`.
- Branch `feat/shadcn-ui` stacked off `feat/responsive-layout`; PR retargeted to `main` after PR #2 merges.

## Review Focus

- Stock 36px controls on mobile: shrinking from 44–46px targets would hurt tapping — Task 2 pins `h-11` in button/input.
- Sonner in dark + AR/RTL: Toaster must follow system theme and bottom-center position — checked in PR preview list (Task 8).
- Dialog replaces bottom-sheet on small screens: wizard/photo dialogs must scroll (`max-h-[92dvh] overflow-y-auto`) — Task 6.
- Teacher marks table at phone width: horizontal scroll wrapper + sticky first column (RTL: right) must survive Table swap — Task 5.
- CLI side effects: init may rewrite layout fonts/globals wholesale — Task 1 backs up globals.css and reviews the diff before merging theme.

---

### Task 0: Branch + docs commit

- [ ] `git checkout -b feat/shadcn-ui` (from `feat/responsive-layout`)
- [ ] Commit spec+plan: `docs: shadcn/ui migration spec and plan`

### Task 1: Init shadcn + add components

**Files:**
- Create: `components.json`, `src/lib/utils.ts`, `src/components/ui/{button,input,label,card,badge,dialog,select,table,progress,tabs,toggle-group,field,sonner,separator}.tsx` (as CLI emits)
- Modify: `package.json`, `pnpm-lock.yaml`, `src/app/globals.css` (CLI may rewrite — merged in Task 2)

**Interfaces:**
- Produces: `cn()` from `@/lib/utils`; ui components importable as `@/components/ui/<name>`; `components.json` records base=radix, style=nova, iconLibrary=lucide, cssVariables=true, aliases `@/components`, `@/components/ui`, `@/lib/utils`.

- [ ] **Step 1:** Back up globals: `cp src/app/globals.css /tmp/globals.bak`
- [ ] **Step 2:** `pnpm dlx shadcn@latest init --help` (learn exact flags), then init non-interactively for template next / base radix / preset nova / lucide / css variables, tailwindCss `src/app/globals.css`. No network/CLI → stop and report, do not hand-fetch registry files.
- [ ] **Step 3:** `pnpm dlx shadcn@latest add button input label card badge dialog select table progress tabs toggle-group field sonner separator -y` (if `field` unknown to registry, retry without it and use Label + `flex flex-col gap-2`).
- [ ] **Step 4:** Review generated files + diffs: `git status`; read `ui/button.tsx`, `ui/dialog.tsx`, `components.json`. Guardrail: if `layout.tsx` font changed, `git checkout -- src/app/layout.tsx`. If globals.css was wholesale replaced, restore from backup before Task 2 merge.
- [ ] **Step 5:** Commit `feat: init shadcn/ui (radix/nova/lucide), add primitives`.

### Task 2: Theme aliases + height bumps + tokens test

**Files:**
- Modify: `src/app/globals.css`, `src/components/ui/button.tsx`, `src/components/ui/input.tsx`, `src/components/ui/select.tsx`, `src/lib/tokens.test.ts`

**Interfaces:**
- `@theme inline` in globals.css maps (exact): `--color-background: var(--bg)`, `--color-foreground: var(--text)`, `--color-card: var(--surface)`, `--color-card-foreground: var(--text)`, `--color-popover: var(--surface)`, `--color-popover-foreground: var(--text)`, `--color-primary: var(--accent)`, `--color-primary-foreground: var(--accent-on)`, `--color-secondary: var(--surface-2)`, `--color-secondary-foreground: var(--text)`, `--color-muted: var(--surface-track)`, `--color-muted-foreground: var(--text-muted)`, `--color-accent: var(--surface-2)`, `--color-accent-foreground: var(--text)`, `--color-border: var(--border)`, `--color-input: var(--border)`, `--color-ring: var(--accent)`, `--color-destructive: var(--missing)`, `--color-destructive-foreground: #ffffff`, `--font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", sans-serif`; radius: `--radius-sm: var(--rad-sm)`, `--radius-md: var(--rad-md)`, `--radius-lg: var(--rad-lg)`, `--radius-xl: calc(var(--rad-lg) + 4px)`; plus `:root { --radius: var(--rad-md) }` for generated `calc(var(--radius)…)` usages. `:root` scale vars renamed `--radius-*` → `--rad-*` (usages in `.nq-card`, `.paper-slip` updated same commit).
- button.tsx: default variant `h-9`→`h-11`, lg `h-10`→`h-11`; input.tsx `h-9`→`h-11`; select trigger `h-9`→`h-11`.

- [ ] **Step 1:** Extend tokens.test.ts: globals contains `@theme inline` and `--color-primary: var(--accent)`; button.tsx and input.tsx contain `h-11` (read files in test).
- [ ] **Step 2:** Run tokens test → FAIL (stock theme refs / h-9).
- [ ] **Step 3:** Merge theme into globals.css per Interfaces (keep backup's token layers + all bespoke classes; add `tw-animate-css` import if CLI didn't); apply height bumps; rename radius scale.
- [ ] **Step 4:** Run tokens test → GREEN; tsc + eslint pass. Commit `feat: Ink & Paper theme aliases for shadcn, h-11 touch targets`.

### Task 3: bits.tsx + NuqtaApp shell

**Files:**
- Modify: `src/components/bits.tsx`, `src/components/NuqtaApp.tsx`, `src/components/ui/badge.tsx` (status variants)

**Interfaces:**
- `toast(msg: string)` keeps its signature; impl delegates to sonner `toast`. `Chip` returns `Badge` with variant `verified|pending|missing|absent` (cva additions in badge.tsx using `bg-[var(--verified-bg)] text-[var(--verified)]` etc.). NuqtaApp renders `<Toaster position="bottom-center" theme="system" duration={2600} />`, `#nq-toast` div removed. TopBar language pill → `ToggleGroup` (single, size sm); sign-out → `Button size="sm" variant="outline"`.

- [ ] **Step 1:** Apply swaps; grep `nq-toast\|nq-chip\|nq-btn` in these files → only bespoke remnants if any.
- [ ] **Step 2:** tsc + vitest + eslint pass. Commit `feat: sonner toast, Badge status chips, ToggleGroup language pill`.

### Task 4: AuthScreen forms

**Files:** Modify: `src/components/AuthScreen.tsx`

**Interfaces:** `.nq-seg` mode tabs → `Tabs/TabsList/TabsTrigger` (value-driven, same state); role choice → `ToggleGroup` single (teacher/student); fields → `FieldGroup/Field/FieldLabel/Input` preserving ids, values, handlers, error text; submit → `Button` (primary default). Ruled-paper backdrop classes unchanged.

- [ ] **Step 1:** Apply swaps. **Step 2:** tsc + vitest + eslint pass. Commit `feat: shadcn Tabs/ToggleGroup/forms in AuthScreen`.

### Task 5: TeacherScreen

**Files:** Modify: `src/components/TeacherScreen.tsx`

**Interfaces:** stats → `Card` grid (responsive classes from PR #2 retained); module seg → `TabsList` `overflow-x-auto flex-nowrap`; marks table → `Table/TableHeader/TableRow/TableHead/TableCell` inside stock scroll wrapper, first-column sticky CSS retargeted (keep `.nq-cell` buttons inside cells); selects → `Select/SelectTrigger/SelectValue/SelectContent/SelectItem` (same values); modals → `Dialog/DialogContent/DialogTitle`; chips → `Badge`; bars → `Progress`; forms → `Field/Input/Button`; toolbar keeps `.nq-toolbar` wrapper.

- [ ] **Step 1:** Apply swaps. **Step 2:** tsc + vitest + eslint pass; grep `nq-btn\|nq-input\|nq-card\|nq-seg\|nq-modal\|nq-table\|nq-bar` → empty in this file. Commit `feat: shadcn primitives in TeacherScreen`.

### Task 6: StudentScreen + SubmitWizard

**Files:** Modify: `src/components/StudentScreen.tsx`, `src/components/SubmitWizard.tsx`

**Interfaces:** cards → `Card`; hero → Card `bg-primary text-primary-foreground border-0`; pass bar → `Progress` (+ kept marker overlay); photo/detail modals → `Dialog` (`max-h-[92dvh] overflow-y-auto`); wizard pad buttons → `Button variant="outline"` grid (keep `.nq-pad` layout class); dropzone, `.nq-paper`, `.paper-slip`, `.nq-stamp`, student-grid/rail classes unchanged; error chip → `Badge variant="missing"`.

- [ ] **Step 1:** Apply swaps. **Step 2:** tsc + vitest + eslint pass. Commit `feat: shadcn primitives in Student/Submit screens`.

### Task 7: Globals cleanup + cache bump

**Files:** Modify: `src/app/globals.css`, `public/sw.js`

**Interfaces:** Remove now-dead `.nq-btn`, `.nq-input/.nq-select`, `.nq-card`, `.nq-hero`, `.nq-chip`, `.nq-bar`, `.nq-seg`, `.nq-modal-back/.nq-modal`, `.nq-toast`, `.nq-scroll`, `.nq-table` base rules (sticky first-col rules retargeted to Table cells in Task 5 live on), `.nq-field-label` if unused. SW cache `nuqta-v4` → `nuqta-v5`.

- [ ] **Step 1:** Grep-driven removal (each removed class verified unused in `src/components`). **Step 2:** Full vitest + tsc + eslint; final grep for migrated classes → empty. Commit `refactor: remove replaced .nq-* classes, SW cache v5`.

### Task 8: Push + PR

- [ ] `git push -u origin feat/shadcn-ui`
- [ ] `gh pr create --base main --head feat/shadcn-ui --title "UI: shadcn/ui migration (Ink & Paper kept)"` — body: stacked note (merge after #2), mapping summary, verification, preview checklist (375/768/1280/1440, AR RTL, dark mode, dialogs scroll on mobile, teacher table scroll+sticky).
- [ ] Report PR URL.
