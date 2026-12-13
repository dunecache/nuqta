# Production Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the Nuqta demo into a secure single-class production app on Vercel + Neon: Better Auth email/password accounts, teacher-approved student enrollment, enforced photo proof, real Web Push (VAPID), scoped SQL, committed Drizzle migrations, teacher-managed modules, XLSX export, and zero demo data.

**Architecture:** One Next.js app (App Router). Better Auth (Drizzle adapter, PostgreSQL) owns identity/sessions; app tables gain ownership/approval columns. Every API route resolves the session server-side via shared guards, then queries with scoped `where`/`inArray`/aggregates. Frontend is split from one 806-line component into shell + Auth/Student/Teacher screens; polling model unchanged.

**Tech Stack:** Next.js 16, React 19, TypeScript strict, Drizzle ORM + `pg` (Neon pooled URL), Better Auth, zod, `web-push`, `exceljs`, Tailwind 4, Vitest (new, unit tests only).

**Spec:** `docs/superpowers/specs/2026-12-13-prod-hardening-design.md`

## Global Constraints

- Exactly **one class** exists. Create-class form prefills code `DB-01` (editable once); second create → 409. No class/enrollment switcher UI.
- **No email confirmation.** Student access requires an **approved** enrollment; joining creates `approval_status = "pending"`. Approve/reject acts on `pending` only; duplicate join while pending/approved is idempotent (returns current status). No revoke of approved enrollments in v1.
- Role is chosen at signup (`teacher | student`), immutable. Teacher signup is rejected once a class owner exists (first-teacher-wins).
- Photo proof: `photoData` must match `data:image/(jpeg|png|webp);base64,…`, decoded size ≤ 1,500,000 bytes, else 400. Stored as TEXT in Neon. No sample-paper bypass anywhere.
- Resubmission allowed only from `missing | disputed | pending`; `verified | absent` → 409.
- Notifications are per-recipient rows keyed by recipient `user_id`; `read` is per-row. Teacher has an inbox.
- Env vars only (no hardcoded URLs): `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Fail fast at boot if `DATABASE_URL`/`BETTER_AUTH_SECRET` missing.
- XLSX export: server-side `exceljs`, owner-only, approved enrollments only.
- Remove `ensureSeed` everywhere; no demo defaults in UI; fresh DB (no data migration).
- Polling unchanged: student overview 8s, teacher board 5s.
- This repo is **not** under git today: Task 1 runs `git init` so each task ends with a commit (root commit after scaffolding).

## Review Focus

- Duplicate join while `pending`/`approved` → expect one enrollment row, current status returned, no duplicate `missing` fan-out (Task 3 test).
- Student submits from `verified` (incl. offline queue flushing late, after teacher verified) → expect 409, and the client **drops** the queued item instead of retrying forever (Tasks 5, 9).
- Pending (unapproved) student hitting overview/submit/export-adjacent endpoints → expect 403 with no class data leaked (Tasks 3, 5).
- Second teacher signup after an owner exists, and invalid/oversize photo (wrong MIME, >1.5MB decoded) → expect rejection/400, nothing stored (Tasks 2, 5).
- XLSX export with zero approved students or zero modules → expect a valid workbook with headers only, not a 500 (Task 8 test).

## File Structure

- Create: `drizzle.config.ts`, `drizzle/**` (generated SQL + meta), `.env.example`, `README.md`
- Create: `src/lib/auth.ts` (Better Auth instance), `src/lib/auth-client.ts`, `src/lib/guards.ts`, `src/lib/rules.ts` (pure transition logic + tests), `src/lib/photo.ts`, `src/lib/notify.ts`, `src/lib/push.ts`, `src/lib/export.ts`, `src/lib/types.ts`, `vitest.config.ts`
- Create: `src/app/api/auth/[...all]/route.ts`, `src/app/api/modules/route.ts`, `src/app/api/teacher/enrollments/route.ts`, `src/app/api/teacher/export/route.ts`
- Create: `src/components/AuthScreen.tsx`, `StudentScreen.tsx`, `SubmitWizard.tsx`, `TeacherScreen.tsx`, `scripts/make-icons.py`, `public/icons/icon-192.png`, `public/icons/icon-512.png`
- Modify: `src/db/schema.ts` (rewrite), `src/db/index.ts` (env-driven, unchanged shape), `src/app/api/classes/route.ts`, `student/overview`, `teacher/board`, `assessments`, `submissions`, `nudge`, `notifications`, `push/subscribe` routes, `src/components/NuqtaApp.tsx` (shell only), `src/lib/calc.ts` (use `weightedGeneral`), `src/lib/outbox.ts` (drop-on-409 flush), `next.config.ts` (headers), `package.json` (deps + scripts)
- Delete: `drizzle.config.json`, `src/lib/seed.ts`, most of current `NuqtaApp.tsx` content (moved to new components)

## Interfaces (shared contracts — do not rename)

- `SessionUser = { id: string; email: string; name: string; role: "teacher" | "student" }` (`src/lib/guards.ts`)
- `getSessionUser(): Promise<SessionUser | null>`; `requireUser(): Promise<SessionUser>`; `requireRole(user, role): void`; `getOwnedClass(user): Promise<ClassRow>` (the single class, owner check); `getApprovedEnrollment(userId: string): Promise<EnrollmentRow>`; `class HttpError extends Error { status: number }`; `errorResponse(e: unknown): Response` — all throw `HttpError` with 401/403/404/409 as appropriate.
- `notifyUsers(items: { userId: string; classId: string; title: string; body: string; kind: string }[]): Promise<void>` (`src/lib/notify.ts`, batch insert)
- `sendPushToUsers(userIds: string[], payload: { title: string; body: string }): Promise<void>` (`src/lib/push.ts`; no-op + `console.warn` when VAPID env absent)
- `validatePhotoData(v: unknown): string | null` (`src/lib/photo.ts`; returns the data URL or `null`); `MAX_PHOTO_BYTES = 1_500_000`
- Pure rules (`src/lib/rules.ts`): `teacherSignupAllowed(hasClassOwner: boolean): boolean`; `statusOnJoin(existing: ApprovalStatus | null): ApprovalStatus`; `canDecideEnrollment(current: ApprovalStatus): boolean`; `canStudentSubmit(status: string | null): boolean`
- `buildStudentsWorkbook(input: ExportInput): Promise<Buffer>` (`src/lib/export.ts`), where `ExportInput = { classLabel: string; assessments: { id: string; heading: string }[]; rows: { studentName: string; email: string; general: number | null; cells: Record<string, { value: number | null; status: string }> }[] }`

---

### Task 1: Tooling, git, env, schema v2, migrations

**Files:** Modify `package.json`, `src/db/schema.ts`, `src/db/index.ts`; Create `drizzle.config.ts`, `.env.example`; Delete `drizzle.config.json`

**Interfaces:** Produces final schema used by every later task: Better Auth tables (`user` incl. `role`, `session`, `account`, `verification`) + app tables with `classes.owner_user_id`, `students.user_id` + `approval_status`, `notifications.recipient_user_id` (drop `studentId`), `push_subs.user_id` (drop `studentId`), indexes listed in spec. `db` export shape unchanged.

- [ ] **Step 1:** `git init`. Install deps: `better-auth web-push exceljs zod` + dev `vitest @types/web-push` (verify Better Auth CLI/core-schema fields against https://www.better-auth.com/docs/concepts/database#core-schema at install time — that page is the source for exact auth-table columns).
- [ ] **Step 2:** Write failing test `src/lib/rules.ts` + `src/lib/rules.test.ts` for the pure rules above (teacher gate, join status, decide-pending-only, submit statuses incl. `verified→false`, `absent→false`, `null→true`). Run `npx vitest run src/lib/rules.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `rules.ts`; add `"test": "vitest run"` and `db:generate|db:migrate|db:studio` scripts to `package.json`.
- [ ] **Step 4:** Rewrite `src/db/schema.ts` per spec (auth tables + app tables + indexes; drop demo column defaults `L2/G3/Mme Benali`; `classes.code` unique; unique `(class_id,user_id)` on students; keep `nuqta_sub_unique`). Write `drizzle.config.ts` (`dialect:"postgresql"`, `schema:"./src/db/schema.ts"`, `out:"./drizzle"`, credentials from `process.env.DATABASE_URL`). Write `.env.example` with the six env vars (placeholders only).
- [ ] **Step 5:** Run `npx vitest run` (pass), `npm run typecheck` (pass). Generate migration: `DATABASE_URL=postgresql://unused:unused@127.0.0.1:5432/unused npx drizzle-kit generate` → `drizzle/*.sql` committed. (No local Postgres in this environment — applying is documented in README, Task 10.)
- [ ] **Step 6:** Commit `feat: schema v2, env config, migration tooling`.

### Task 2: Better Auth core + guards

**Files:** Create `src/lib/auth.ts`, `src/lib/auth-client.ts`, `src/lib/guards.ts`, `src/app/api/auth/[...all]/route.ts`; Modify `src/db/index.ts` (throw if `BETTER_AUTH_SECRET` missing too)

**Interfaces:** Consumes schema from Task 1. Produces `auth` (server), `authClient` (browser), guard helpers + `SessionUser`/`HttpError`/`errorResponse` exactly as in Interfaces above. Auth route mounted at `/api/auth/[...all]` via `toNextJsHandler(auth)`; `emailAndPassword.enabled=true`, min password length 8, rate limiting enabled (`rateLimit: { enabled: true }`), `user.additionalFields.role = { type:"string", required:true, input:true }`.

- [ ] **Step 1:** Write failing test in `rules.test.ts` already covering `teacherSignupAllowed` (done Task 1) — here assert via a tiny route-less check: `DATABASE_URL` unset import of `src/db/index.ts` throws (spawn `node -e` with tsx? simpler: test `guards` HttpError mapping: `errorResponse(new HttpError(403,"x"))` → status 403 JSON). Add `src/lib/guards.test.ts`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `auth.ts` with `drizzleAdapter(db,{provider:"pg"})` and `databaseHooks.user.create.before`: if `role==="teacher"` and a `classes` row exists → throw (use `teacherSignupAllowed`). Implement `guards.ts` (`getSessionUser` via `auth.api.getSession({ headers: await headers() })`, `requireUser`, `requireRole`, `getOwnedClass`, `getApprovedEnrollment`, `HttpError`, `errorResponse`). Implement `auth-client.ts` (`createAuthClient` from `better-auth/react`) and the catch-all route.
- [ ] **Step 4:** Run vitest + typecheck → pass.
- [ ] **Step 5:** Commit `feat: Better Auth + session guards`.

### Task 3: Classes API — create (one class), join (pending), approve/reject

**Files:** Rewrite `src/app/api/classes/route.ts`; Create `src/app/api/teacher/enrollments/route.ts`; Delete `src/lib/seed.ts` and remove all `ensureSeed` imports/calls repo-wide (`grep -rn ensureSeed src` must be empty at end of this task — interim routes keep compiling, so remove calls but keep routes else broken: replace each call with nothing; routes from Tasks 4–6 are rewritten next)

**Interfaces:** Produces:
- `GET /api/classes` → `{ class: ClassRow | null, role, myEnrollment: { id, approvalStatus } | null }` for UI bootstrap (single class, no `code` param).
- `POST /api/classes` (teacher) body `{ code?, name, level, groupName }` → 201 class; 409 if a class exists. `teacherName` derived from session user name.
- `POST /api/classes/join` (student) body `{ code }` → `{ approvalStatus }`; idempotent per `statusOnJoin`; creates pending enrollment; notifies owner (`notifyUsers` + `sendPushToUsers` stub-free — push lib arrives Task 6, so call only `notifyUsers` here and add push call in Task 6).
- `POST /api/teacher/enrollments` (owner) body `{ enrollmentId, decision: "approve" | "reject" }` → approve: status→approved, batch-insert `missing` submissions for all class assessments (`onConflictDoNothing`), notify student; reject: status→rejected, notify student. Non-pending → 409 via `canDecideEnrollment`.

- [ ] **Step 1:** Extend `rules.test.ts` if needed (join idempotency already covered). Add integration-shaped test only for `statusOnJoin` (exists). No DB available — verification is typecheck + manual smoke in Task 11.
- [ ] **Step 2:** Implement routes with zod bodies (`code` trimmed/uppercased, max lengths), wrapped in `try { … } catch (e) { return errorResponse(e) }`.
- [ ] **Step 3:** `grep -rn "ensureSeed\|lib/seed" src` → empty; delete `seed.ts`. Typecheck (older routes still reference removed helper — fix by deleting calls only).
- [ ] **Step 4:** Vitest + typecheck → pass. Commit `feat: one-class create/join/approve APIs`.

### Task 4: Modules + assessments (teacher-managed, scoped)

**Files:** Create `src/app/api/modules/route.ts`; Rewrite `src/app/api/assessments/route.ts`

**Interfaces:** Produces:
- `POST /api/modules` (owner) `{ name, nameAr?, coef, examWeight }` → 201. `PATCH /api/modules` `{ id, name?, nameAr?, coef?, examWeight? }` → 200 (rename/edit). `DELETE /api/modules { id }` → 409 if assessments exist for module, else 200.
- `POST /api/assessments` (owner) `{ moduleId, kind, name, maxScore }` → creates assessment, batch-inserts `missing` for **approved** enrollments only, `notifyUsers` to each approved student's `userId`. Response `{ assessment, notified }`.

- [ ] **Step 1:** Implement directly (no new pure logic); verification = typecheck + Task 11 smoke.
- [ ] **Step 2:** Typecheck pass. Commit `feat: teacher module management + scoped assessments`.

### Task 5: Submissions + photo enforcement + scoped overview/board queries

**Files:** Create `src/lib/photo.ts`, `src/lib/photo.test.ts`; Rewrite `src/app/api/submissions/route.ts`, `src/app/api/student/overview/route.ts`, `src/app/api/teacher/board/route.ts`; Modify `src/lib/calc.ts` (no change — `weightedGeneral` already exported; client uses it in Task 9)

**Interfaces:** Produces:
- `validatePhotoData(v: unknown): string | null` — string matching `^data:image/(jpeg|png|webp);base64,`, base64-decodable, decoded length ≤ `MAX_PHOTO_BYTES`.
- `POST /api/submissions` (student, approved enrollment in assessment's class): body `{ assessmentId, value, photoData }`; photo required (400), value in `[0,max]` (400), `canStudentSubmit(currentStatus)` else 409; upsert on `nuqta_sub_unique` (`onConflictDoUpdate` set value/photo/`pending`). → `{ ok:true, status:"pending" }`.
- `PATCH /api/submissions` (owner of assessment's class): `{ id, action: verify|dispute|absent|clear }`; dispute clears value+photo and `notifyUsers` student.
- `GET /api/submissions?id=` → owner or the submitting student only, else 403.
- `GET /api/student/overview` (session-based, no params): approved enrollment required (403 pending). All queries scoped by `classId`/`studentId`; class averages via SQL `avg` over verified. Response shape: `{ class, student:{id,name}, modules, assessments, mySubs, averages, notifications, todo }` (same field names as today).
- `GET /api/teacher/board` (owner): scoped joins; `grid`, `stats` (SQL aggregates or scoped in-memory over class-filtered rows only), `pendingQueue`, `logs`, plus `pendingEnrollments: { id, name, email, createdAt }[]`.

- [ ] **Step 1:** Write `photo.test.ts`: valid jpeg data URL passes; png passes; `text/html` rejected; non-data-URL rejected; oversize (>1.5MB decoded) rejected; null/number rejected.
- [ ] **Step 2:** Run → FAIL. Implement `photo.ts` → PASS.
- [ ] **Step 3:** Rewrite the three routes per interfaces (no full-table selects remaining: `grep -rn "select().from(submissions)" src/app/api` must show only scoped queries).
- [ ] **Step 4:** Vitest + typecheck pass. Commit `feat: photo enforcement, submission rules, scoped queries`.

### Task 6: Push library + nudge + notifications (recipient-scoped)

**Files:** Create `src/lib/push.ts`, `src/lib/notify.ts`; Rewrite `src/app/api/nudge/route.ts`, `src/app/api/notifications/route.ts`, `src/app/api/push/subscribe/route.ts`; Modify `src/app/api/assessments/route.ts` + `submissions` dispute + enrollments approve/reject to call `sendPushToUsers`

**Interfaces:** Produces `notifyUsers`/`sendPushToUsers` per Interfaces. `POST /api/push/subscribe` (any authed user) `{ endpoint, keys:{p256dh,auth} }` → upsert by endpoint with `userId`. `GET /api/notifications` → rows where `recipient_user_id = user.id`, desc, limit 30. `PATCH /api/notifications { ids }` → updates only own rows. `POST /api/nudge` (owner) `{ moduleId? }` → scoped missing/disputed of approved enrollments, per-user notify + push, reminder log, trilingual copy text (unchanged format).

- [ ] **Step 1:** Implement `push.ts` with `web-push`: lazy `setVapidDetails(VAPID_SUBJECT, public, private)` only when all env present; send with error handling, delete sub on 404/410. `notify.ts` batch insert helper.
- [ ] **Step 2:** Wire the four call sites. Typecheck pass. Commit `feat: VAPID push + recipient-scoped notifications/nudge`.

### Task 7: XLSX export

**Files:** Create `src/lib/export.ts`, `src/lib/export.test.ts`, `src/app/api/teacher/export/route.ts`

**Interfaces:** `buildStudentsWorkbook(input)` per Interfaces. `GET /api/teacher/export` (owner) → `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition: attachment; filename="DB-01-students.xlsx"` (use actual class code). Sheet `Students`: columns `Student | Email | General` then per assessment two columns headed `<Module> · <Assessment> — mark` / `— status` (`—` for null value).

- [ ] **Step 1:** Write test: build workbook from 2 rows × 1 assessment, reload with ExcelJS, assert header + cell values; empty-rows input → valid workbook headers only.
- [ ] **Step 2:** Run → FAIL. Implement `export.ts` + route (scoped queries; averages via existing `moduleStats`/`weightedGeneral` on scoped data).
- [ ] **Step 3:** Vitest + typecheck pass. Commit `feat: teacher XLSX export`.

### Task 8: Frontend — types, shell, auth, student

**Files:** Create `src/lib/types.ts`, `src/components/AuthScreen.tsx`, `StudentScreen.tsx`, `SubmitWizard.tsx`; Rewrite `src/components/NuqtaApp.tsx` (shell: session gate via `authClient.useSession()`, SW registration, offline banner, `TopBar`); Modify `src/lib/outbox.ts` (`flushQueue`: drop item on 409 instead of keeping it)

**Interfaces:** Consumes APIs from Tasks 2–6. `types.ts` exports `Cls, Mod, Assess, MySub, Notif, ApprovalStatus` (moved from old `NuqtaApp.tsx`, `examWeight`/`coef` numbers). AuthScreen: sign-in form; sign-up form with role toggle (teacher option hidden/disabled with explanatory text once `GET /api/classes` shows a class exists — server still enforces). StudentScreen: states `no-enrollment` (join form), `pending` (waiting screen), `rejected` (re-request), `approved` (current UI minus demo/sample-paper). SubmitWizard: step 1 requires photo (no sample button, Continue disabled without image), keypad + confirm steps kept; client uses `weightedGeneral` from `calc.ts`.

- [ ] **Step 1:** Implement per interfaces; delete session-from-localStorage logic (`nuqta-session`/`nuqta-teacher` keys, signOut → `authClient.signOut()`).
- [ ] **Step 2:** Typecheck + lint pass. Commit `feat: auth screens + student UI`.

### Task 9: Frontend — teacher screen, enrollment approvals, export button, real push subscribe

**Files:** Create `src/components/TeacherScreen.tsx` (board + ReviewModal + NewAssessModal + Modules manager + pending-enrollment list); Modify `src/components/NuqtaApp.tsx` (role routing), `src/components/StudentScreen.tsx` (real push subscribe: `Notification.requestPermission` + `pushManager.subscribe` with `NEXT_PUBLIC_VAPID_PUBLIC_KEY` → `POST /api/push/subscribe`)

**Interfaces:** TeacherScreen states: `not-owner-yet` (create-class form, code prefilled `DB-01`), `owner` (current board + sections: pending enrollments with Approve/Reject calling `POST /api/teacher/enrollments`, Modules create/rename/edit/delete, Download XLSX anchor/button → `/api/teacher/export`).

- [ ] **Step 1:** Implement. Remove all demo copy/defaults (`NQ-L2G3`, `Yacine`, demo card, sample paper) — `grep -rn "NQ-L2G3\|Yacine\|Live demo\|sample" src` empty except sample handling removed.
- [ ] **Step 2:** Typecheck + lint pass. Commit `feat: teacher board, approvals, XLSX button, real push`.

### Task 10: PWA icons, security headers, README/env docs

**Files:** Create `scripts/make-icons.py`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `README.md`; Modify `next.config.ts` (headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`)

**Interfaces:** Icons: accent `#2f4bc7` rounded square + white dot + `N` glyph approximated by shapes (stdlib PNG writer via PIL is available: `from PIL import Image, ImageDraw`). README: Neon + Vercel setup, env table, `npm run db:migrate` step, first-teacher ordering, VAPID generation (`npx web-push generate-vapid-keys`).

- [ ] **Step 1:** Run `python3 scripts/make-icons.py`; verify files exist and manifest paths resolve.
- [ ] **Step 2:** Add headers + README. Typecheck/lint pass. Commit `feat: PWA icons, security headers, deploy docs`.

### Task 11: Full verification

**Files:** none (fixes only)

- [ ] **Step 1:** `npm run test && npm run typecheck && npm run lint && npm run build` → all green.
- [ ] **Step 2:** `grep -rn "ensureSeed\|seed" src/app src/lib src/components` → no runtime seed references; `grep -rn "from(submissions)" src/app/api` → only scoped queries.
- [ ] **Step 3:** Migration sanity: `npx drizzle-kit generate` reports no schema drift (re-run produces no new file). Applying to Neon is user's deploy step (no local PG/Neon credentials in this environment) — state this explicitly in handoff.
- [ ] **Step 4:** Manual smoke checklist from spec (signup→create→module→409 second class→join pending→approve→photo 400→photo submit→verify→nudge→XLSX→sign-out blocks APIs) — execute against any reachable Postgres if the user provides `DATABASE_URL`; otherwise mark as pending-user-step in handoff. Commit fixes if any: `fix: verification pass`.
