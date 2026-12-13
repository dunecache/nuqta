# Module Form Labels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every input in the teacher's create-module form a visible label (and placeholders on edit-row name inputs) so no field is unidentifiable.

**Architecture:** Pure JSX/styling change in `ModuleManager`/`ModuleRow` in `src/components/TeacherScreen.tsx`. No state, API, or behavior changes.

**Tech Stack:** React 19, Tailwind utility classes already in use (`nq-input`, `text-[13px] text-[var(--mute)]` label pattern used elsewhere in the app).

**Spec:** `docs/superpowers/specs/2026-12-14-module-form-labels-design.md`

## Global Constraints

- Visible label text (verbatim): `Module name`, `Arabic name (optional)`, `Coefficient`, `Exam weight %`.
- Keep existing placeholders: `New module name`, `الاسم بالعربية (اختياري)`.
- No behavior/API/state changes; do not run a production build (user instruction).

## Review Focus

- A teacher with an existing module whose name was cleared sees an identifiable empty field (placeholder) in the edit row — covered by adding placeholders in Step 2.
- A teacher on a narrow screen: labels must not break the responsive grid — each label+input stacks inside its own grid cell (Step 1 structure).

---

### Task 1: Visible labels in module forms

**Files:**
- Modify: `src/components/TeacherScreen.tsx` (ModuleManager create form ~line 451, ModuleRow name inputs ~line 495)

**Interfaces:**
- Consumes: nothing new.
- Produces: labeled fields with label texts exactly as in Global Constraints.

- [ ] **Step 1:** In the create form, wrap each of the 4 inputs in a `<div>` containing `<label className="mb-1 block text-[13px] text-[var(--mute)]" htmlFor="...">` + the input with matching `id` (`mod-name`, `mod-name-ar`, `mod-coef`, `mod-exam-weight`). Keep placeholders and the grid classes unchanged.
- [ ] **Step 2:** In `ModuleRow`, add `placeholder="Module name"` and `placeholder="Arabic name"` to the two name inputs. Leave coef/exam inputs as-is (adjacent visible text already present).
- [ ] **Step 3:** Verify: `pnpm exec tsc --noEmit` zero errors attributable to this change; existing Vitest suite still passes. No production build.
- [ ] **Step 4:** Commit `fix: visible labels for module create/edit inputs` and push (user's standing workflow in this session).
