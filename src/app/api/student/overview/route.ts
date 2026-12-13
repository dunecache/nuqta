import { desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  assessments,
  modules,
  notifications,
  submissions,
} from "@/db/schema";
import {
  HttpError,
  errorResponse,
  getApprovedEnrollment,
  getTheClass,
  requireRole,
  requireUser,
} from "@/lib/guards";

export const dynamic = "force-dynamic";

/** Session-scoped student overview. Approved enrollment required. */
export async function GET() {
  try {
    const user = await requireUser();
    requireRole(user, "student");
    const enrollment = await getApprovedEnrollment(user.id);
    const cls = await getTheClass();
    if (enrollment.classId !== cls.id) throw new HttpError(403, "Not enrolled in this class");

    const mods = await db
      .select()
      .from(modules)
      .where(eq(modules.classId, cls.id));
    const ass = await db
      .select()
      .from(assessments)
      .where(eq(assessments.classId, cls.id))
      .orderBy(assessments.createdAt);

    const mySubs = await db
      .select({
        assessmentId: submissions.assessmentId,
        status: submissions.status,
        typedValue: submissions.typedValue,
        hasPhoto: sql<boolean>`(${submissions.photoData} is not null)`,
        updatedAt: submissions.updatedAt,
      })
      .from(submissions)
      .where(eq(submissions.studentId, enrollment.id));
    const myMap: Record<
      string,
      { status: string; value: number | null; photo: boolean; updatedAt: string }
    > = {};
    for (const s of mySubs) {
      myMap[s.assessmentId] = {
        status: s.status,
        value: s.typedValue != null ? Number(s.typedValue) : null,
        photo: s.hasPhoto,
        updatedAt: String(s.updatedAt),
      };
    }

    // Anonymous class averages (verified only) via SQL aggregate, class-scoped.
    const avgByAssess: Record<string, { avg: number | null; verified: number; total: number }> = {};
    for (const a of ass) {
      avgByAssess[a.id] = { avg: null, verified: 0, total: 0 };
    }
    if (ass.length) {
      const aggRows = await db
        .select({
          assessmentId: submissions.assessmentId,
          avg: sql<number | null>`avg(case when ${submissions.status} = 'verified' then ${submissions.typedValue} end)`,
          verified: sql<number>`count(*) filter (where ${submissions.status} in ('verified', 'pending'))`,
          total: sql<number>`count(*) filter (where ${submissions.status} <> 'absent')`,
        })
        .from(submissions)
        .where(inArray(submissions.assessmentId, ass.map((a) => a.id)))
        .groupBy(submissions.assessmentId);
      for (const r of aggRows) {
        avgByAssess[r.assessmentId] = {
          avg: r.avg != null ? Number(r.avg) : null,
          verified: Number(r.verified),
          total: Number(r.total),
        };
      }
    }

    const notifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientUserId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(20);

    const todo = ass.filter((a) => {
      const m = myMap[a.id];
      return !m || m.status === "missing" || m.status === "disputed";
    });

    return Response.json({
      class: cls,
      student: { id: enrollment.id, name: enrollment.name, email: enrollment.email },
      modules: mods,
      assessments: ass,
      mySubs: myMap,
      averages: avgByAssess,
      notifications: notifs,
      todo,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
