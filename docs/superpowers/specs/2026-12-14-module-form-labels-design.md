# Module form labels — design (short)

## Problem
In the teacher's create-module form (`src/components/TeacherScreen.tsx`), the
Coefficient and Exam weight % inputs have only invisible `aria-label`s — no
visible label or placeholder, so a teacher cannot tell which number field is
which.

## Design (approved by user)
- Wrap each create-form input in a labeled field: small visible label above
  the input — "Module name", "Arabic name (optional)", "Coefficient",
  "Exam weight %". Keep existing placeholders as hints; keep the responsive
  grid layout (label + input stacked per cell).
- Consistency bonus: edit-row (ModuleRow) name inputs gain placeholders
  ("Module name" / "Arabic name") so empty fields are identifiable; their
  coef/exam inputs already have adjacent visible text, unchanged.
- No behavior, API, or state changes. Labels are the existing i18n-free
  English strings already used in this component (aria-labels) — moved to
  visible text, not new copy.
