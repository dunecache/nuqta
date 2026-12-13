# Nuqta — نقطة

A single-class gradebook PWA: students photograph their graded paper and type
the mark (photo proof required) → teacher verifies against the photo → live
board, module averages, exam simulator, XLSX export. FR / AR (RTL) / EN.

## How it works

- **One class** (code `DB-01` by default), created by the first teacher.
  Teacher registration closes once a class owner exists.
- **Students register, then request to join with the class code.** The teacher
  approves/rejects on the board — no email confirmation. Only approved
  students can submit marks.
- **Modules are teacher-managed**: create/rename modules, set coefficient and
  exam weight, create assessments → students submit.
- Marks: TD + interro average (40%) + exam (60%) per module (configurable),
  normalized to /20; general average is coefficient-weighted.

## Local development

```bash
pnpm install
cp .env.example .env.local   # fill in DATABASE_URL + BETTER_AUTH_SECRET
pnpm db:migrate              # apply drizzle/ migrations to your Postgres
pnpm dev
```

Then sign up as the **teacher first** (teacher registration closes after the
class owner exists), create the class, then register student accounts.

> Termux note: native binaries (esbuild) can fail under `LD_PRELOAD`.
> Run them as `env -u LD_PRELOAD pnpm …`, and for `drizzle-kit` also set
> `ESBUILD_BINARY_PATH` to the `@esbuild/android-arm64@0.25.12` binary in
> `node_modules/.pnpm`. Turbopack is unsupported on android/arm64 — build
> with `pnpm exec next build --webpack`. Not needed on Vercel/Linux.

## Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Neon pooled connection string |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | Public origin, e.g. `https://nuqta.vercel.app` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Web Push public key |
| `VAPID_PRIVATE_KEY` | Web Push private key (`npx web-push generate-vapid-keys`) |
| `VAPID_SUBJECT` | `mailto:you@example.com` |

## Deploy (Vercel + Neon)

1. Create a Neon database; copy its pooled connection string.
2. Import this repo into Vercel; set all env variables above in
   Project Settings → Environment Variables (`BETTER_AUTH_URL` = your
   production domain).
3. Run migrations once against Neon: `pnpm db:migrate` with
   `DATABASE_URL` pointing at Neon (locally or in a Vercel build step).
4. Deploy. Sign up as teacher **first**, create the class, add modules and
   assessments, then share the class code with students.

## Scripts

- `pnpm dev` / `pnpm build` / `pnpm start`
- `pnpm test` — Vitest unit tests (rules, guards, photo validation, XLSX export)
- `pnpm typecheck`, `pnpm lint`
- `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:studio`
- `python3 scripts/make-icons.py` — regenerate PWA icons in `public/icons/`

## Known limitations (v1)

- No email sending: no email confirmation and no password-reset emails.
  Student access is gated by teacher approval instead.
- Photos stored as base64 TEXT in Postgres (validated jpeg/png/webp, ≤1.5 MB).
  Move to object storage (e.g. Vercel Blob) if volume grows.
- Polling updates (5–8s), no websockets. Auto-reminders are manual nudges;
  the board flags assessments as auto-due after 2 days.
