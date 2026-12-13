import { db } from "@/db";
import { notifications } from "@/db/schema";

export interface NotifyItem {
  userId: string;
  classId: string;
  title: string;
  body: string;
  kind: string;
  studentId?: string | null;
}

/** Batch-insert per-recipient inbox rows. No-op on empty input. */
export async function notifyUsers(items: NotifyItem[]): Promise<void> {
  if (!items.length) return;
  await db.insert(notifications).values(
    items.map((i) => ({
      classId: i.classId,
      recipientUserId: i.userId,
      studentId: i.studentId ?? null,
      title: i.title.slice(0, 200),
      body: i.body.slice(0, 500),
      kind: i.kind,
    }))
  );
}
