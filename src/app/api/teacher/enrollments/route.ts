import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assessments, students, submissions } from "@/db/schema";
import {
  HttpError,
  errorResponse,
  getOwnedClass,
  requireRole,
  requireUser,
} from "@/lib/guards";
import { notifyUsers } from "@/lib/notify";
import { sendPushToUsers } from "@/lib/push";
import { canDecideEnrollment } from "@/lib/rules";
import type { ApprovalStatus } from "@/db/schema";

const decideBody = z.object({
  enrollmentId: z.string().uuid(),
  decision: z.enum(["approve", "reject"]),
});

/** Owner approves/rejects a pending enrollment. Approve fans out missing rows. */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    requireRole(user, "teacher");
    const cls = await getOwnedClass(user);
    const { enrollmentId, decision } = decideBody.parse(await req.json());

    const rows = await db
      .select()
      .from(students)
      .where(and(eq(students.id, enrollmentId), eq(students.classId, cls.id)))
      .limit(1);
    const enrollment = rows[0];
    if (!enrollment) throw new HttpError(404, "Enrollment not found");
    if (!canDecideEnrollment(enrollment.approvalStatus as ApprovalStatus)) {
      throw new HttpError(409, "Enrollment is not pending");
    }

    const approved = decision === "approve";
    await db.transaction(async (tx) => {
      await tx
        .update(students)
        .set({ approvalStatus: approved ? "approved" : "rejected" })
        .where(eq(students.id, enrollment.id));
      if (approved) {
        const ass = await tx
          .select({ id: assessments.id })
          .from(assessments)
          .where(eq(assessments.classId, cls.id));
        if (ass.length) {
          await tx
            .insert(submissions)
            .values(
              ass.map((a) => ({
                assessmentId: a.id,
                studentId: enrollment.id,
                status: "missing",
              }))
            )
            .onConflictDoNothing();
        }
      }
    });

    // Notification is best-effort: the decision already committed.
    await notifyUsers([
      {
        userId: enrollment.userId,
        classId: cls.id,
        studentId: enrollment.id,
        title: approved ? `Welcome to ${cls.code}` : `Join request declined`,
        body: approved
          ? "Your teacher approved your enrollment. Add your open marks — start with the oldest one."
          : "Your teacher declined your join request for this class.",
        kind: approved ? "enrollment_approved" : "enrollment_rejected",
      },
    ]).catch((e) => console.error("[enrollments] notify failed", e));
    await sendPushToUsers([enrollment.userId], {
      title: approved ? `Welcome to ${cls.code}` : "Join request declined",
      body: approved
        ? "Your teacher approved your enrollment. Add your open marks."
        : "Your teacher declined your join request for this class.",
    });
    return Response.json({ ok: true, approvalStatus: approved ? "approved" : "rejected" });
  } catch (e) {
    return errorResponse(e);
  }
}
