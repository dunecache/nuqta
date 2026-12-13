import { z } from "zod";
import { sql } from "drizzle-orm";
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
    const code = (body.code?.trim().toUpperCase() || "DB-01").slice(0, 20);
    // Serialize creators on an advisory lock so concurrent creates cannot
    // both pass the single-class check.
    const row = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(424242)`);
      const existing = await tx.select({ id: classes.id }).from(classes).limit(1);
      if (existing.length) throw new HttpError(409, "A class already exists");
      const [created] = await tx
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
      return created;
    });
    return Response.json({ class: row }, { status: 201 });
  } catch (e) {
    const code254 = (e as { cause?: { code?: string } })?.cause?.code;
    if (code254 === "23505") {
      return errorResponse(new HttpError(409, "A class already exists"));
    }
    return errorResponse(e);
  }
}
