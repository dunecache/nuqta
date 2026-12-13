import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { students } from "@/db/schema";
import {
  HttpError,
  errorResponse,
  getEnrollmentForUser,
  getTheClass,
  requireRole,
  requireUser,
} from "@/lib/guards";
import { notifyUsers } from "@/lib/notify";
import { sendPushToUsers } from "@/lib/push";
import { statusOnJoin } from "@/lib/rules";

const joinBody = z.object({ code: z.string().trim().min(1).max(20) });

/**
 * Student requests to join the class by code. Creates a *pending* enrollment
 * (teacher approval required); duplicate joins are idempotent.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    requireRole(user, "student");
    const { code } = joinBody.parse(await req.json());
    const cls = await getTheClass();
    if (cls.code.toUpperCase() !== code.trim().toUpperCase()) {
      throw new HttpError(404, "Invalid class code");
    }

    const existing = await getEnrollmentForUser(user.id);
    if (existing) {
      const next = statusOnJoin(existing.approvalStatus as "pending" | "approved" | "rejected");
      if (next !== existing.approvalStatus) {
        await db
          .update(students)
          .set({ approvalStatus: next })
          .where(eq(students.id, existing.id));
        await notifyUsers([
          {
            userId: cls.ownerUserId,
            classId: cls.id,
            title: "New join request",
            body: `${user.name} requests to join ${cls.code}. Review on the board.`,
            kind: "enrollment_request",
          },
        ]).catch((e) => console.error("[join] notify failed", e));
        await sendPushToUsers([cls.ownerUserId], {
          title: "New join request",
          body: `${user.name} requests to join ${cls.code}. Review on the board.`,
        });
      }
      return Response.json({ approvalStatus: next, enrollmentId: existing.id });
    }

    const inserted = await db
      .insert(students)
      .values({
        classId: cls.id,
        userId: user.id,
        name: user.name,
        email: user.email,
        approvalStatus: "pending",
      })
      .onConflictDoNothing()
      .returning();
    const row = inserted[0];
    if (!row) {
      // Lost a concurrent-join race — return the existing enrollment.
      const again = await getEnrollmentForUser(user.id);
      return Response.json({
        approvalStatus: again?.approvalStatus ?? "pending",
        enrollmentId: again?.id,
      });
    }
    // Notification is best-effort: the enrollment already succeeded.
    await notifyUsers([
      {
        userId: cls.ownerUserId,
        classId: cls.id,
        title: "New join request",
        body: `${user.name} requests to join ${cls.code}. Review on the board.`,
        kind: "enrollment_request",
      },
    ]).catch((e) => console.error("[join] notify failed", e));
    await sendPushToUsers([cls.ownerUserId], {
      title: "New join request",
      body: `${user.name} requests to join ${cls.code}. Review on the board.`,
    });
    return Response.json(
      { approvalStatus: row.approvalStatus, enrollmentId: row.id },
      { status: 201 }
    );
  } catch (e) {
    return errorResponse(e);
  }
}
