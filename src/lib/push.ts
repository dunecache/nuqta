import { setVapidDetails, sendNotification } from "web-push";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";

let configured: boolean | null = null;
let warned = false;

function ensureConfigured(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subj = process.env.VAPID_SUBJECT;
  if (!pub || !priv || !subj) {
    if (!warned) {
      console.warn("[push] VAPID env missing — Web Push disabled");
      warned = true;
    }
    configured = false;
    return false;
  }
  setVapidDetails(subj, pub, priv);
  configured = true;
  return true;
}

/**
 * Best-effort Web Push to all subscriptions of the given users.
 * Never throws; prunes endpoints that return 404/410.
 */
export async function sendPushToUsers(
  userIds: string[],
  payload: { title: string; body: string }
): Promise<void> {
  if (!userIds.length) return;
  try {
    if (!ensureConfigured()) return;
    const subs = await db
      .select()
      .from(pushSubscriptions)
      .where(inArray(pushSubscriptions.userId, userIds));
    for (const s of subs) {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload)
        );
      } catch (e) {
        const code = (e as { statusCode?: number })?.statusCode;
        if (code === 404 || code === 410) {
          await db
            .delete(pushSubscriptions)
            .where(eq(pushSubscriptions.id, s.id))
            .catch(() => {});
        }
      }
    }
  } catch (e) {
    console.error("[push] send failed", e);
  }
}
