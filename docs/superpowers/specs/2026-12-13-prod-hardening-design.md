# Nuqta production hardening — design

## Intent

Nuqta is currently a demo: anyone who knows a class code is "the teacher",
anyone with a `studentId` can read that student (`NuqtaApp.tsx:54`), photos are
optional, push is a stub, several routes load the entire `submissions` table
into JS memory, and there are no migrations or `.env`. This work turns it into
a real, deployable app on **Vercel + Neon Postgres** with real accounts,
enforced authorization, mandatory photo proof, working Web Push, committed
migrations, and no demo data.

## Goals

1. **Real auth** — email/password accounts (Better Auth, Drizzle adapter),
   httpOnly session cookies, password hashing handled by the library.
   **No email confirmation**: a student account is usable only after the
   teacher approves their class enrollment (see Identity & roles).
2. **Authorization on every route** — teacher owns classes; students only see
   and act on their own enrollment. Server-side checks, never client trust.
3. **Migrations** — `drizzle-kit generate` output committed under `drizzle/`,
   applied with `db:migrate` against Neon (`DATABASE_URL`).
4. **Working push** — VAPID Web Push (`web-push` package), real
   `PushManager` subscription on the client, server sends on nudge, dispute,
   and new assessment; dead endpoints (404/410) pruned.
5. **Photo proof enforced** — submissions without a valid image are rejected
   by the API (400), not just discouraged by the UI. Sample-paper bypass
   removed.
6. **Scoped queries** — no full-table `select()` + JS filtering; `where`/
   `inArray`/joins/SQL aggregates, upserts on the existing unique index,
   batch inserts, indexes on hot paths.
7. **No demo** — `ensureSeed()` and all calls removed, demo credentials/demo
   card/sample paper removed from the UI. Fresh Neon DB, no data migration.
8. **Teacher XLSX export (added by user)** — the teacher can download all
   student data as `.xlsx`: per-student rows with module averages and
   per-assessment marks/statuses. Generated server-side (`ExcelJS` — the
   maintained lib; npm `xlsx`/SheetJS carries known unpatched advisories),
   owner-only, never exposed to students.
9. **Security baseline** — validated request bodies (zod), security headers,
   env-var config only (no hardcoded DB URL), auth rate limiting.

## Non-goals

- No OCR (mark stays manually typed; photo is proof for the teacher).
- No social login, no magic links.
- No migration of existing demo rows into production.
- No realtime websockets (polling stays).
- No admin/back-office beyond teacher-owned classes.
- **No multi-class tenancy (decided by user):** the system supports exactly
  **one class** (code `DB-01`). The first teacher creates it; there is no
  class switcher, no per-student multi-enrollment UI. The `classes` table is
  kept, but the app/API enforces a single row (second create → 409).
- **Modules are teacher-managed (decided by user):** no seeded modules.
  The teacher creates modules and renames/edits them (name, Arabic name,
  coefficient, exam weight) at any time.

## Constraints

- Deployment target is Vercel; database is Neon (Vercel Postgres successor),
  reached via pooled `DATABASE_URL`. Node-postgres `Pool` works with the
  Neon pooler.
- The user provides: Neon database + `DATABASE_URL`, Vercel project, VAPID
  keys and OAuth-free secrets as Vercel env vars. The builder ships
  `.env.example`; secrets never enter the repo.
- Better Auth verified against current docs: `drizzleAdapter(db,{provider:"pg"})`,
  `emailAndPassword` enabled, handler mounted at `/api/auth/[...all]` via
  `toNextJsHandler`, client via `better-auth/react`.

## Approaches considered

1. **Vercel + Neon + Better Auth email/password (chosen).** Library-handled
   hashing/sessions, error-prone parts not hand-rolled. Costs: user needs
   Vercel/Neon accounts and env secrets; no email sending in v1 — student
   access is gated by teacher approval, not email confirmation (decided).
2. **Self-hosted custom auth.** argon2 + signed cookies by hand. Rejected:
   hand-rolled auth is exactly the risk this hardening is meant to remove.
3. **Managed auth (Clerk etc.).** Rejected by user selection: vendor lock-in,
   external dependency, awkward fit for class-code join flow.

## Design

### Identity & roles

- Better Auth tables (`user`, `session`, `account`, `verification`) generated
  into the Drizzle schema alongside app tables; one migration history.
- `user.role`: `teacher | student`, fixed at signup (additional field).
- `classes.owner_user_id` → `user.id` (the teacher who created it). Exactly
  one class exists (creation form defaults the code to `DB-01`, editable
  once); a second create attempt is rejected (409). A teacher who is not the
  owner has no class access.
- `students.user_id` → `user.id`, unique per `(class_id, user_id)` (in
  practice: one enrollment per student account, in the single class),
  re-validated server-side on every request.
- **Teacher-approved enrollment (decided by user):** there is no email
  confirmation. A student registers an account, submits a class code, and
  the enrollment is created as `pending` (`students.approval_status`:
  `pending | approved | rejected`). The class's owning teacher sees pending
  requests on the board and approves/rejects them. Only `approved`
  enrollments can view the class, submit marks, or receive class
  notifications; approval creates the `missing` submission rows and notifies
  the student (inbox + push), as does rejection. Rejected students may
  re-request (back to `pending`). The class code is an invite to *request*
  joining, not a credential.
- Teacher accounts need no approval: signup → create the class immediately.
- **First-teacher-wins (builder's call):** teacher signup is open only until
  a class owner exists; afterwards the API rejects new teacher accounts
  (a stray teacher account sees a dead-end screen). Deploy order matters:
  the real teacher signs up first. Accepted risk: no SMTP ⇒ no password
  reset path in v1.
- **Class creation fields (builder's call):** code (prefilled `DB-01`),
  name, level, groupName. `teacherName` is derived from the teacher
  account's display name; the demo defaults (`Mme Benali` etc.) are dropped
  from the schema — no demo name may appear in production nudges.
- **Enrollment edges (builder's call):** approve/reject act on `pending`
  only (no revoke of approved enrollments in v1). Duplicate join while
  `pending`/`approved` is idempotent — returns current status, no duplicate.
- **Resubmission (builder's call):** students may (re)submit only from
  `missing`/`disputed` (and replace their own `pending`); `verified` and
  `absent` reject with 409 — verified marks never silently regress.
- **Notifications (builder's call):** per-recipient rows, keyed by
  recipient `user_id` (`read` is per-row, no shared broadcast row). The
  teacher gets an inbox too (join requests, submissions activity).

### Modules (teacher-managed)

- `POST /api/modules` (create: name, nameAr, coef, examWeight) and
  `PATCH /api/modules` (rename / edit coef / exam weight) — owner only.
- `DELETE /api/modules` — owner only, and only when the module has no
  assessments (409 otherwise; avoids destroying submission history).
- Board gains a "Modules" management section (create + rename inline).
  Assessments are created inside a module as today, so the teacher builds:
  class → modules → assessments → students submit.

### Authorization matrix (server-enforced)

| Route | Teacher | Student |
|---|---|---|
| `GET/POST /api/classes` (create/list own) | own classes only | — |
| `POST /api/classes/join` | — | any authenticated student; creates `pending` enrollment |
| `POST /api/teacher/enrollments` (approve/reject) | owner only | — |
| `GET /api/student/overview` | — | enrollment belongs to caller **and is approved** |
| `GET /api/teacher/board` | `class.owner = caller`; includes pending enrollments | — |
| `POST/PATCH/DELETE /api/modules` | owner only | — |
| `POST /api/assessments`, `POST /api/nudge` | owner only | — |
| `POST /api/submissions` | — | own **approved** enrollment; photo required |
| `PATCH /api/submissions` (verify/dispute/absent/clear) | class owner only | — |
| `GET /api/teacher/export` (XLSX download) | owner only | — |
| `GET/PATCH /api/notifications` | scoped to caller | scoped to caller |
| `POST /api/push/subscribe` | own subs | own subs |

Sessions come from Better Auth (`auth.api.getSession`); the old
`localStorage` ids (`nuqta-session`, `nuqta-teacher`) are deleted.

### Schema & migrations

- `drizzle.config.ts` (replaces `.json`) reading `DATABASE_URL` from env.
- Scripts: `db:generate`, `db:migrate`, `db:studio`. Generated SQL committed.
  Vercel build does **not** auto-migrate; deploy docs state the migrate step.
- Index additions: `submissions(student_id)`, `(assessment_id,status)`,
  `assessments(class_id)`, `students(class_id)`, `notifications(class_id,
  student_id, created_at)`, `push_subs(student_id)`.
- `students.email` kept denormalized for display; identity is `user_id`.

### Photo proof

- API validation: `photoData` must be a `data:image/jpeg|png|webp;base64,…`
  string, decoded size ≤ 1.5 MB, valid base64 — else 400. Applies to direct
  POST and offline-queue flush (same endpoint).
- UI: wizard cannot continue past step 1 without a photo; "Use sample paper"
  removed; disabled states reflect this.
- Storage (builder's call, correctable): keep base64 TEXT in Neon for v1 —
  no new vendor/token; size cap keeps rows bounded. Vercel Blob is the
  follow-up if volume grows.

### Push

- `web-push` server-side; env `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (keypair generated once, documented in
  `.env.example`; values set in Vercel).
- Client: real `pushManager.subscribe({applicationServerKey})`, keys stored
  in `push_subs` (endpoint unique, upsert). Local `Notification` ping
  retained as instant feedback only.
- Sends (best-effort, never fail the request): nudge → affected students,
  dispute → student, new assessment → approved class students, enrollment
  approved/rejected → student, new join request → class teacher.
  404/410 → delete sub. (`push_subs` keys to `user.id`, so teachers can be
  reached too.)

### Queries

- Replace whole-table scans in `submissions`, `nudge`, `student/overview`,
  `teacher/board` with scoped `where(eq/inArray…)`, joins for the board
  grid, SQL `avg/count` aggregates for class averages and board stats.
- Submission POST becomes an `onConflictDoUpdate` upsert on
  `nuqta_sub_unique`; fan-outs use batch inserts.
- `weightedGeneral()` in `lib/calc.ts` actually used by the client (delete
  the inline duplicate).

### Frontend

- Auth screen: sign-in/sign-up forms (Better Auth client), role choice at
  signup, no prefilled demo values, no demo card.
- Teacher: create-class form when owning none; board unchanged otherwise.
- Student: join-by-code panel when not enrolled; a "waiting for teacher
  approval" screen while `pending` (and a rejected state with re-request).
  No class/enrollment switcher — one class only.
- Teacher: pending-enrollment requests on the board with Approve/Reject;
  approving flips status and fans out `missing` rows server-side.
- Teacher: "Download XLSX" button on the board → `GET /api/teacher/export`
  (students × assessments grid: value + status, module/general averages,
  approved enrollments only).
- PWA icons: generate and commit `public/icons/icon-192.png`, `icon-512.png`
  (maskable reuse) so installability works; referenced paths already exist
  in `layout.tsx`/`manifest.webmanifest`.

### Security baseline

- zod schemas on all mutating API bodies; unknown fields rejected.
- Headers in `next.config.ts`: `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`.
- Better Auth rate limiting on auth endpoints; password min length ≥ 8.
- `DATABASE_URL`/`BETTER_AUTH_SECRET` required at boot (fail fast, as today).

### Removal

- Delete `src/lib/seed.ts` + every `ensureSeed()` call (8 routes).
- Remove demo defaults, demo card, sample-paper UI, "Live demo" copy.
- Local dev bootstraps by signing up the first teacher in the UI.

## Open decisions (human's call)

1. ~~**Email confirmation**~~ — **Decided:** none. Student access is gated by
   teacher approval of the enrollment instead (see Identity & roles).
   Password-reset emails remain impossible without an SMTP provider; add
   later when a mailer exists (out of scope for v1).
2. **Photo storage**: proposal is base64 TEXT in Neon (above). Vercel Blob
   instead? (extra vendor + token, cleaner at scale)
3. **Role fixed at signup** (proposal) vs. per-class role. With one class
   this mostly collapses: one teacher account owns the class, everyone else
   is a student — proposal: role chosen at signup, immutable.
4. **`DB-01` interpretation** (builder's call, correctable): `DB-01` is the
   single class's code, prefilled (editable) in the teacher's create-class
   form — not a separate database name and not a module name.

## Verification

- `npm run typecheck && npm run lint && npm run build` green.
- Migrations apply cleanly against a fresh Postgres (Neon branch or local PG
  if available in the environment); app boots with only `.env.example` vars.
- Manual smoke: teacher signup → create class `DB-01` → create + rename a
  module → second class create rejected (409) → student signup → join →
  student blocked (pending) → teacher approves → submit without photo (400)
  → submit with photo (pending) → teacher verify → averages/simulator →
  nudge creates inbox + push attempt → sign-out blocks APIs → teacher
  downloads XLSX and it matches the board grid.

## Phasing

1. Schema + migrations + Better Auth + authorization on all routes.
2. Scoped queries + photo enforcement (API + wizard).
3. Push (VAPID send path), PWA icons, headers/zod, demo removal, teacher
   XLSX export, docs (`.env.example`, deploy/migrate steps).
