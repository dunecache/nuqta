# shadcn/ui migration (Ink & Paper theme kept) — design

## Problem
UI is hand-rolled CSS classes (`.nq-btn` ×39, `.nq-card` ×19, `.nq-input`
×18, custom modal/toast/seg/chip/bar/table) in `src/app/globals.css` +
`src/components/bits.tsx`. No component library: focus/keyboard/a11y and
overlay behavior are manual, and every new control reinvents styling.

## Design (approved direction: full migration, Ink & Paper kept)

New branch `feat/shadcn-ui`, stacked off `feat/responsive-layout`
(PR #2 open), own PR retargeted to `main` after #2 merges. No behavior,
API, copy, or i18n changes — tag/component swaps only.

### Init (Tailwind v4, existing project)
- `pnpm dlx shadcn@latest init` matching: template `next`, base **radix**,
  preset/style **nova**, icons **lucide**, CSS vars on,
  `tailwindCssFile: src/app/globals.css`, aliases `@/components`,
  `@/components/ui`, `@/lib/utils` (existing `@/*` → `./src/*`).
- Add: `button input label card badge dialog select table progress tabs
  toggle-group field sonner separator`. CLI deps land via pnpm
  (radix primitives, lucide-react, sonner, clsx, tailwind-merge,
  class-variance-authority, tw-animate-css).
- Guardrail: init must not rewrite `layout.tsx` fonts (Space Grotesk,
  `--font-display` stays); inspect diff, revert font/layout side effects.

### Theme mapping (Ink & Paper → shadcn tokens, no rename churn)
Current semantic vars keep their names (`--bg`, `--surface`, `--accent`,
`--text-muted`, status vars…); a Tailwind v4 `@theme inline` block aliases
shadcn colors onto them, so stock components (`bg-primary`,
`text-muted-foreground`, `border-input`, `ring-ring`…) resolve to our
palette in both schemes:
`--color-background: var(--bg)`, `--color-foreground/-card/-popover:
var(--text)/var(--surface)`, `--color-primary: var(--accent)`,
`--color-primary-foreground: var(--accent-on)`, `--color-secondary/
-accent: var(--surface-2)`, `--color-muted: var(--surface-track)`,
`--color-muted-foreground: var(--text-muted)`, `--color-border/-input:
var(--border)`, `--color-ring: var(--accent)`,
`--color-destructive: var(--missing)`.
Radius scale renamed `--radius-sm/md/lg` → `--rad-sm/md/lg` in `:root`
(only `.nq-card`/`.paper-slip` used them) and re-exposed via
`--radius-sm/md/lg/xl` in `@theme inline`.
Dark mode stays `prefers-color-scheme` (no `.dark` class, no toggle):
aliases reference the flipping vars, and Tailwind v4's default `dark:`
variant is media-based, so generated components work unchanged.

### Component mapping
| Current | shadcn |
|---|---|
| `.nq-btn` (39) primary/default/small | `Button` (heights bumped, see below) |
| `.nq-input` + `.nq-field-label` (18/4) | `Input` inside `FieldGroup`/`Field`/`FieldLabel` |
| `.nq-select` (2, TeacherScreen modal) | `Select` (+ `SelectGroup`/`SelectItem`) |
| `.nq-card` (19), `.nq-hero` | `Card` (+ `CardHeader/Content` where a heading exists), hero = `bg-primary text-primary-foreground` |
| `.nq-modal-back/.nq-modal` (5) | `Dialog` + `DialogTitle` (sr-only where visual title exists), `max-h-[92dvh] overflow-y-auto` |
| `.nq-toast` + `toast()` (`bits.tsx:13`, `#nq-toast` in NuqtaApp) | `sonner` `toast()` — same exported `toast(msg)` signature, call sites untouched; `<Toaster duration={2600}/>` replaces the div |
| `.nq-seg` auth tabs (2), lang pill (`bits.tsx:95`) | `Tabs`/`TabsList` (auth), `ToggleGroup` single (language) |
| `.nq-seg` module tabs (TeacherScreen, scrollable) | `TabsList` with `overflow-x-auto, flex-nowrap` |
| `.nq-chip` status (`bits.tsx:67` + inline) | `Badge` + custom status variants (verified/pending/missing/absent) in `ui/badge.tsx` cva |
| `.nq-bar` (2), `.nq-bar.pass` marker | `Progress`; pass marker kept as wrapper overlay CSS |
| `.nq-table/.nq-table th/td` | `Table` structure; sticky first column + RTL rules kept in CSS |
| `.nq-cell` status buttons (44px) | kept as-is (status cycling buttons, not a stock primitive) |
| `.nq-pad`, `.nq-drop`, `.nq-paper`, `.paper-slip`, `.nq-stamp`, `.ruled-bg`, `.student-grid`, `.nq-toolbar` | kept bespoke (pin pad, dropzone, paper/photo, layouts) |
| TopBar sign-out small btn | `Button size="sm"` |

### Touch targets (non-regression)
Stock Button/Input heights (36px) shrink our 44–46px targets — unacceptable
on mobile. Post-add edits in `ui/button.tsx` / `ui/input.tsx`: default
heights `h-11` (44px), inputs `h-11`; `size="sm"` only where the old UI was
already small (TopBar sign-out). Tokens test extended to pin `h-11` in
button.tsx/input.tsx and the `@theme inline` alias block.

### Non-goals
- No theme toggle, no sidebar/shell restructure, no Drawer (vaul) — Dialog
  centered on all sizes, no icon/copy sweep (status glyphs ✓◔!✕– stay),
  no Tooltip/Skeleton/Empty redesigns, no API/i18n/behavior changes.
- No local production build (user instruction); Vercel preview is the
  visual check (auth, teacher table/modals, wizard, student, AR RTL, dark).

## Verification
Vitest (extended tokens test) + `tsc --noEmit` + ESLint green; grep zero
`.nq-btn/.nq-input/.nq-card/.nq-modal/.nq-toast/.nq-chip/.nq-bar` in
`src/components`. PR description lists preview checks.
