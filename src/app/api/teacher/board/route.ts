import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  assessments,
  modules,
  reminderLogs,
  students,
  submissions,
} from "@/db/schema";
import {
  errorResponse,
  getOwnedClass,
  requireRole,
  requireUser,
} from "@/lib/guards";

export const dynamic = "force-dynamic";

/** Owner-only live board; all queries scoped to the single class. */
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
      .select({ id: students.id, name: students.name, email: students.email, userId: students.userId })
      .from(students)
      .where(and(eq(students.classId, cls.id), eq(students.approvalStatus, "approved")));
    const pendingEnrollments = await db
      .select({ id: students.id, name: students.name, email: students.email, createdAt: students.createdAt })
      .from(students)
      .where(and(eq(students.classId, cls.id), eq(students.approvalStatus, "pending")))
      .orderBy(students.createdAt);
    const ass = await db
      .select()
      .from(assessments)
      .where(eq(assessments.classId, cls.id))
      .orderBy(assessments.createdAt);

    // Project columns WITHOUT photo_data — polling must not haul megabytes.
    // Pending photos are fetched separately below, only for the review queue.
    const relSubs = ass.length
      ? await db
          .select({
            id: submissions.id,
            assessmentId: submissions.assessmentId,
            studentId: submissions.studentId,
            typedValue: submissions.typedValue,
            status: submissions.status,
            hasPhoto: sql<boolean>`(${submissions.photoData} is not null)`,
            updatedAt: submissions.updatedAt,
          })
          .from(submissions)
          .where(inArray(submissions.assessmentId, ass.map((a) => a.id)))
      : [];

    const grid: Record<string, { status: string; value: number | null; hasPhoto: boolean; id: string; updatedAt: string }> = {};
    for (const s of relSubs) {
      grid[`${s.assessmentId}:${s.studentId}`] = {
        status: s.status,
        value: s.typedValue != null ? Number(s.typedValue) : null,
        hasPhoto: s.hasPhoto,
        id: s.id,
        updatedAt: String(s.updatedAt),
      };
    }

    const pendingIds = relSubs.filter((s) => s.status === "pending").map((s) => s.id);
    const photoRows = pendingIds.length
      ? await db
          .select({ id: submissions.id, photoData: submissions.photoData })
          .from(submissions)
          .where(inArray(submissions.id, pendingIds))
      : [];
    const photoById = new Map(photoRows.map((r) => [r.id, r.photoData]));

    const stats = ass.map((a) => {
      const rel = relSubs.filter((s) => s.assessmentId === a.id);
      const expected = rel.filter((s) => s.status !== "absent").length || rel.length;
      const done = rel.filter((s) => s.status === "verified" || s.status === "pending").length;
      const vs = rel
        .filter((s) => s.status === "verified" && s.typedValue != null)
        .map((s) => Number(s.typedValue));
      const ageDays = Math.floor((Date.now() - new Date(a.createdAt).getTime()) / 86400000);
      return {
        id: a.id,
        done,
        expected,
        avg: vs.length ? vs.reduce((x, y) => x + y, 0) / vs.length : null,
        pending: rel.filter((s) => s.status === "pending").length,
        missing: rel.filter((s) => s.status === "missing" || s.status === "disputed").length,
        ageDays,
        autoDue: ageDays >= 2,
      };
    });

    const pendingQueue = relSubs
      .filter((s) => s.status === "pending")
      .sort((x, y) => +new Date(x.updatedAt) - +new Date(y.updatedAt))
      .map((s) => ({
        id: s.id,
        assessmentId: s.assessmentId,
        studentId: s.studentId,
        value: s.typedValue != null ? Number(s.typedValue) : null,
        photo: photoById.get(s.id) ?? null,
        updatedAt: s.updatedAt,
        studentName: approved.find((x) => x.id === s.studentId)?.name ?? "?",
        assessment: ass.find((x) => x.id === s.assessmentId),
      }));

    const logs = await db
      .select()
      .from(reminderLogs)
      .where(eq(reminderLogs.classId, cls.id))
      .orderBy(desc(reminderLogs.createdAt))
      .limit(10);

    return Response.json({
      class: cls,
      modules: mods,
      students: approved,
      pendingEnrollments,
      assessments: ass,
      grid,
      stats,
      pendingQueue,
      logs,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
