import { z } from "zod";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { errorResponse, requireUser } from "@/lib/guards";

const subscribeBody = z.object({
  endpoint: z.string().min(1).max(1000),
  keys: z.object({
    p256dh: z.string().min(1).max(500),
    auth: z.string().min(1).max(500),
  }),
});

/** Store (or refresh) the caller's Web Push subscription. */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = subscribeBody.parse(await req.json());
    await db
      .insert(pushSubscriptions)
      .values({
        endpoint: body.endpoint,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
        userId: user.id,
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { p256dh: body.keys.p256dh, auth: body.keys.auth, userId: user.id },
      });
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
