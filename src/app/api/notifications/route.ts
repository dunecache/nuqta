import { z } from "zod";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { errorResponse, requireUser } from "@/lib/guards";

export const dynamic = "force-dynamic";

/** Caller's own inbox (per-recipient rows). */
export async function GET() {
  try {
    const user = await requireUser();
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientUserId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    return Response.json({ notifications: rows });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Mark own notifications read (other users' rows are never touched). */
export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const { ids } = z
      .object({ ids: z.array(z.string().uuid()).max(50) })
      .parse(await req.json());
    if (ids.length) {
      await db
        .update(notifications)
        .set({ read: true })
        .where(
          and(
            inArray(notifications.id, ids),
            eq(notifications.recipientUserId, user.id)
          )
        );
    }
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
