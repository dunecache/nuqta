import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { assessments, students, submissions } from "@/db/schema";
import {
  HttpError,
  errorResponse,
  getApprovedEnrollment,
  getEnrollmentForUser,
  getOwnedClass,
  requireRole,
  requireUser,
} from "@/lib/guards";
import { notifyUsers } from "@/lib/notify";
import { sendPushToUsers } from "@/lib/push";
import { validatePhotoData } from "@/lib/photo";

export const dynamic = "force-dynamic";

const postBody = z.object({
  assessmentId: z.string().uuid(),
  value: z.number(),
  photoData: z.unknown(),
});

const patchBody = z.object({
  id: z.string().uuid(),
  action: z.enum(["verify", "dispute", "absent", "clear"]),
});

/** Student submits a mark with mandatory photo proof → pending. */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    requireRole(user, "student");
    const enrollment = await getApprovedEnrollment(user.id);
    const body = postBody.parse(await req.json());

    const photo = validatePhotoData(body.photoData);
    if (!photo) throw new HttpError(400, "Photo proof is required (jpeg/png/webp image)");

    const aRows = await db
      .select()
      .from(assessments)
      .where(eq(assessments.id, body.assessmentId))
      .limit(1);
    const assess = aRows[0];
    if (!assess) throw new HttpError(404, "Assessment not found");
    if (assess.classId !== enrollment.classId) {
      throw new HttpError(403, "Assessment is not in your class");
    }

    const max = Number(assess.maxScore);
    if (!Number.isFinite(body.value) || body.value < 0 || body.value > max) {
      throw new HttpError(400, `Mark must be between 0 and ${max}`);
    }

    // Atomic conditional upsert: the conflict update applies only while the
    // current status allows resubmission (missing/disputed/pending). A
    // teacher verifying concurrently therefore cannot be overwritten —
    // setWhere skips the update and returning yields no row → 409.
    const written = await db
      .insert(submissions)
      .values({
        assessmentId: body.assessmentId,
        studentId: enrollment.id,
        typedValue: String(body.value),
        photoData: photo,
        status: "pending",
        note: "",
      })
      .onConflictDoUpdate({
        target: [submissions.assessmentId, submissions.studentId],
        set: {
          typedValue: String(body.value),
          photoData: photo,
          status: "pending",
          note: "",
          updatedAt: new Date(),
        },
        setWhere: inArray(submissions.status, ["missing", "disputed", "pending"]),
      })
      .returning({ id: submissions.id });
    if (!written.length) {
      throw new HttpError(409, "This mark can no longer be changed");
    }
    return Response.json({ ok: true, status: "pending" });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Teacher verifies/disputes/marks absent/clears a submission in their class. */
export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    requireRole(user, "teacher");
    const cls = await getOwnedClass(user);
    const { id, action } = patchBody.parse(await req.json());

    const rows = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, id))
      .limit(1);
    const sub = rows[0];
    if (!sub) throw new HttpError(404, "Submission not found");

    const aRows = await db
      .select()
      .from(assessments)
      .where(eq(assessments.id, sub.assessmentId))
      .limit(1);
    const assess = aRows[0];
    if (!assess || assess.classId !== cls.id) {
      throw new HttpError(403, "Submission is not in your class");
    }

    if (action === "verify") {
      await db
        .update(submissions)
        .set({ status: "verified", updatedAt: new Date() })
        .where(eq(submissions.id, id));
    } else if (action === "dispute") {
      await db
        .update(submissions)
        .set({ status: "disputed", typedValue: null, photoData: null, updatedAt: new Date() })
        .where(eq(submissions.id, id));
      const sRows = await db
        .select({ userId: students.userId })
        .from(students)
        .where(eq(students.id, sub.studentId))
        .limit(1);
      if (sRows[0]) {
        await notifyUsers([
          {
            userId: sRows[0].userId,
            classId: cls.id,
            studentId: sub.studentId,
            title: `${assess.name} was not accepted`,
            body: "Your teacher could not read the photo. Please scan it again.",
            kind: "disputed",
          },
        ]).catch((e) => console.error("[submissions] notify failed", e));
        await sendPushToUsers([sRows[0].userId], {
          title: `${assess.name} was not accepted`,
          body: "Your teacher could not read the photo. Please scan it again.",
        });
      }
    } else if (action === "absent") {
      await db
        .update(submissions)
        .set({ status: "absent", typedValue: null, photoData: null, updatedAt: new Date() })
        .where(eq(submissions.id, id));
    } else {
      await db
        .update(submissions)
        .set({ status: "missing", typedValue: null, photoData: null, updatedAt: new Date() })
        .where(eq(submissions.id, id));
    }
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Fetch one submission: class owner or the submitting student only. */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const id = new URL(req.url).searchParams.get("id") || "";
    if (!id) throw new HttpError(400, "id required");
    const rows = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, id))
      .limit(1);
    const sub = rows[0];
    if (!sub) throw new HttpError(404, "Submission not found");

    if (user.role === "teacher") {
      const cls = await getOwnedClass(user);
      const aRows = await db
        .select({ classId: assessments.classId })
        .from(assessments)
        .where(eq(assessments.id, sub.assessmentId))
        .limit(1);
      if (!aRows[0] || aRows[0].classId !== cls.id) {
        throw new HttpError(403, "Submission is not in your class");
      }
    } else {
      const enrollment = await getEnrollmentForUser(user.id);
      if (!enrollment || enrollment.id !== sub.studentId) {
        throw new HttpError(403, "Not your submission");
      }
    }
    return Response.json({ submission: sub });
  } catch (e) {
    return errorResponse(e);
  }
}
