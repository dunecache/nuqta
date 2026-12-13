export type Status = "missing" | "pending" | "verified" | "disputed" | "absent";

export interface ModuleStatInput {
  assessments: { id: string; kind: string; maxScore: number }[];
  mySubs: Record<string, { status: Status; value: number | null }>;
}

export function normalizeTo20(value: number | null, max: number) {
  if (value == null || Number.isNaN(value)) return null;
  return (value * 20) / max;
}

export function moduleStats(
  input: ModuleStatInput,
  examWeightPct = 60
) {
  const wExam = examWeightPct / 100;
  const wCC = 1 - wExam;
  const ccVals: number[] = [];
  let exam: number | null = null;
  for (const a of input.assessments) {
    const s = input.mySubs[a.id];
    if (!s) continue;
    if (s.status !== "verified" && s.status !== "pending") continue;
    const n = normalizeTo20(s.value, a.maxScore);
    if (n == null) continue;
    if (a.kind === "Exam") exam = n;
    else ccVals.push(n);
  }
  const cc = ccVals.length ? ccVals.reduce((x, y) => x + y, 0) / ccVals.length : null;
  const avg = cc != null && exam != null ? cc * wCC + exam * wExam : null;
  let need: number | null = null;
  if (cc != null && exam == null) {
    const raw = (10 - cc * wCC) / wExam;
    need = raw;
  }
  return { cc, exam, avg, need, wExam, wCC };
}

export function weightedGeneral(
  mods: { id: string; coef: number; avg: number | null; cc: number | null }[]
) {
  let num = 0;
  let den = 0;
  for (const m of mods) {
    const v = m.avg ?? m.cc;
    if (v == null) continue;
    num += v * m.coef;
    den += m.coef;
  }
  return den ? num / den : null;
}

export const fmt = (n: number | null | undefined) =>
  n == null || Number.isNaN(n) ? "—" : String(Math.round(n * 100) / 100);
