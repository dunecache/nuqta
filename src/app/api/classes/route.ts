import { z } from "zod";
import { db } from "@/db";
import { classes } from "@/db/schema";
import {
  HttpError,
  errorResponse,
  getEnrollmentForUser,
  getSessionUser,
  requireRole,
  requireUser,
} from "@/lib/guards";

export const dynamic = "force-dynamic";

const createBody = z.object({
  code: z.string().trim().max(20).optional(),
  name: z.string().trim().min(1).max(80),
  level: z.string().trim().min(1).max(20),
  groupName: z.string().trim().min(1).max(20),
});

/** Bootstrap for the UI: the single class (if any), caller role, own enrollment.
 *  Unauthenticated callers get only { class } (used to close teacher signup). */
export async function GET() {
  try {
    const user = await getSessionUser();
    const rows = await db.select().from(classes).limit(1);
    if (!user) {
      return Response.json({ class: rows[0] ?? null, role: null, myEnrollment: null });
    }
    const enrollment =
      user.role === "student" ? await getEnrollmentForUser(user.id) : null;
    return Response.json({
      class: rows[0] ?? null,
      role: user.role,
      myEnrollment: enrollment
        ? { id: enrollment.id, approvalStatus: enrollment.approvalStatus }
        : null,
    });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Teacher creates the one class. Second create → 409. */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    requireRole(user, "teacher");
    const body = createBody.parse(await req.json());
    const existing = await db.select({ id: classes.id }).from(classes).limit(1);
    if (existing.length) throw new HttpError(409, "A class already exists");
    const code = (body.code?.trim().toUpperCase() || "DB-01").slice(0, 20);
    const [row] = await db
      .insert(classes)
      .values({
        code,
        name: body.name,
        level: body.level,
        groupName: body.groupName,
        teacherName: user.name,
        ownerUserId: user.id,
      })
      .returning();
    return Response.json({ class: row }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
