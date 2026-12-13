import { NextResponse } from "next/server";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";
import { eq, and, or, isNull, desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureSeed();
  const { searchParams } = new URL(req.url);
  const studentId = searchParams.get("studentId") || "";
  const classId = searchParams.get("classId") || "";
  if (studentId && classId) {
    const rows = await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.classId, classId), or(eq(notifications.studentId, studentId), isNull(notifications.studentId))))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    return NextResponse.json({ notifications: rows });
  }
  if (classId) {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.classId, classId))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    return NextResponse.json({ notifications: rows });
  }
  return NextResponse.json({ error: "classId required" }, { status: 400 });
}

export async function PATCH(req: Request) {
  await ensureSeed();
  const b = await req.json().catch(() => ({}));
  const ids: string[] = b.ids || [];
  for (const id of ids.slice(0, 50)) {
    await db.update(notifications).set({ read: true }).where(eq(notifications.id, id));
  }
  return NextResponse.json({ ok: true });
}
