import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assessments, modules, students, submissions } from "@/db/schema";
import {
  HttpError,
  errorResponse,
  getOwnedClass,
  requireRole,
  requireUser,
} from "@/lib/guards";
import { notifyUsers } from "@/lib/notify";
import { sendPushToUsers } from "@/lib/push";

const createBody = z.object({
  moduleId: z.string().uuid(),
  kind: z.enum(["TD", "Interro", "Exam"]).default("Interro"),
  name: z.string().trim().min(1).max(40),
  maxScore: z.number().min(1).max(100).default(20),
});

/** Owner creates an assessment; fans out missing rows + inbox to approved students. */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    requireRole(user, "teacher");
    const cls = await getOwnedClass(user);
    const body = createBody.parse(await req.json());

    const modRows = await db
      .select()
      .from(modules)
      .where(and(eq(modules.id, body.moduleId), eq(modules.classId, cls.id)))
      .limit(1);
    if (!modRows[0]) throw new HttpError(404, "Module not found");

    const { row, approved } = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(assessments)
        .values({
          classId: cls.id,
          moduleId: body.moduleId,
          kind: body.kind,
          name: body.name,
          maxScore: String(body.maxScore),
        })
        .returning();
      const studs = await tx
        .select({ id: students.id, userId: students.userId })
        .from(students)
        .where(
          and(eq(students.classId, cls.id), eq(students.approvalStatus, "approved"))
        );
      if (studs.length) {
        await tx
          .insert(submissions)
          .values(
            studs.map((s) => ({
              assessmentId: created.id,
              studentId: s.id,
              status: "missing",
            }))
          )
          .onConflictDoNothing();
      }
      return { row: created, approved: studs };
    });

    // Notification is best-effort: the assessment already committed.
    if (approved.length) {
      await notifyUsers(
        approved.map((s) => ({
          userId: s.userId,
          classId: cls.id,
          studentId: s.id,
          title: `${row.name} is open`,
          body: `Snap your paper and type the mark (out of ${body.maxScore}). Photo proof is required.`,
          kind: "assessment",
        }))
      ).catch((e) => console.error("[assessments] notify failed", e));
      await sendPushToUsers(
        approved.map((s) => s.userId),
        {
          title: `${row.name} is open`,
          body: `Snap your paper and type the mark (out of ${body.maxScore}). Photo proof is required.`,
        }
      );
    }
    return Response.json({ assessment: row, notified: approved.length }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
