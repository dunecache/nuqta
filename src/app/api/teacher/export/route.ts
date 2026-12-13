import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { assessments, modules, students, submissions } from "@/db/schema";
import {
  errorResponse,
  getOwnedClass,
  requireRole,
  requireUser,
} from "@/lib/guards";
import { moduleStats, weightedGeneral } from "@/lib/calc";
import { buildStudentsWorkbook, type ExportRow } from "@/lib/export";

export const dynamic = "force-dynamic";

/** Owner downloads all approved students' marks as XLSX. */
export async function GET() {
  try {
    const user = await requireUser();
    requireRole(user, "teacher");
    const cls = await getOwnedClass(user);

    const mods = await db
      .select()
      .from(modules)
      .where(eq(modules.classId, cls.id));
    const approved = await db
      .select()
      .from(students)
      .where(and(eq(students.classId, cls.id), eq(students.approvalStatus, "approved")))
      .orderBy(students.name);
    const ass = await db
      .select()
      .from(assessments)
      .where(eq(assessments.classId, cls.id))
      .orderBy(assessments.createdAt);
    const relSubs = ass.length
      ? await db
          .select({
            assessmentId: submissions.assessmentId,
            studentId: submissions.studentId,
            typedValue: submissions.typedValue,
            status: submissions.status,
          })
          .from(submissions)
          .where(inArray(submissions.assessmentId, ass.map((a) => a.id)))
      : [];

    const modById = new Map(mods.map((m) => [m.id, m]));
    const rows: ExportRow[] = approved.map((st) => {
      const cells: ExportRow["cells"] = {};
      for (const a of ass) {
        const s = relSubs.find(
          (x) => x.assessmentId === a.id && x.studentId === st.id
        );
        cells[a.id] = {
          value: s?.typedValue != null ? Number(s.typedValue) : null,
          status: s?.status ?? "missing",
        };
      }
      const perMod = mods.map((m) => {
        const mAss = ass.filter((a) => a.moduleId === m.id);
        const mySubs: Record<string, { status: "missing" | "pending" | "verified" | "disputed" | "absent"; value: number | null }> = {};
        for (const a of mAss) mySubs[a.id] = cells[a.id] as never;
        const stats = moduleStats(
          {
            assessments: mAss.map((a) => ({
              id: a.id,
              kind: a.kind,
              maxScore: Number(a.maxScore),
            })),
            mySubs,
          },
          m.examWeight
        );
        return { id: m.id, coef: m.coef, avg: stats.avg, cc: stats.cc };
      });
      return {
        studentName: st.name,
        email: st.email,
        general: weightedGeneral(perMod),
        cells,
      };
    });

    const buf = await buildStudentsWorkbook({
      classLabel: cls.code,
      assessments: ass.map((a) => ({
        id: a.id,
        heading: `${modById.get(a.moduleId)?.name ?? ""} · ${a.name}`,
      })),
      rows,
    });

    const filename = `${cls.code.replace(/[^A-Za-z0-9_-]/g, "")}-students.xlsx`;
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
