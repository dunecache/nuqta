import { NextResponse } from "next/server";
import { db } from "@/db";
import { assessments, classes, modules, notifications, students, submissions } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";
import { eq, or, isNull, desc, and } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureSeed();
  const { searchParams } = new URL(req.url);
  const studentId = searchParams.get("studentId") || "";
  if (!studentId) return NextResponse.json({ error: "studentId required" }, { status: 400 });

  const sRows = await db.select().from(students).where(eq(students.id, studentId)).limit(1);
  const student = sRows[0];
  if (!student) return NextResponse.json({ error: "student not found" }, { status: 404 });

  const cRows = await db.select().from(classes).where(eq(classes.id, student.classId)).limit(1);
  const cls = cRows[0];
  const mods = await db.select().from(modules).where(eq(modules.classId, cls.id));
  const ass = await db.select().from(assessments).where(eq(assessments.classId, cls.id));

  const mySubs = await db.select().from(submissions).where(eq(submissions.studentId, student.id));
  const myMap: Record<string, { status: string; value: number | null; photo: boolean; updatedAt: string }> = {};
  for (const s of mySubs) {
    myMap[s.assessmentId] = {
      status: s.status,
      value: s.typedValue != null ? Number(s.typedValue) : null,
      photo: !!s.photoData,
      updatedAt: String(s.updatedAt),
    };
  }

  // anonymous class averages (verified only), no names
  const allSubs = await db.select().from(submissions);
  const avgByAssess: Record<string, { avg: number | null; verified: number; total: number }> = {};
  for (const a of ass) {
    const rel = allSubs.filter((s) => s.assessmentId === a.id);
    const vs = rel.filter((s) => s.status === "verified" && s.typedValue != null).map((s) => Number(s.typedValue));
    avgByAssess[a.id] = {
      avg: vs.length ? vs.reduce((x, y) => x + y, 0) / vs.length : null,
      verified: rel.filter((s) => s.status === "verified" || s.status === "pending").length,
      total: rel.filter((s) => s.status !== "absent").length || rel.length,
    };
  }

  const notifs = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.classId, cls.id),
        or(eq(notifications.studentId, student.id), isNull(notifications.studentId))
      )
    )
    .orderBy(desc(notifications.createdAt))
    .limit(20);

  const todo = ass.filter((a) => {
    const m = myMap[a.id];
    return !m || m.status === "missing" || m.status === "disputed";
  });

  return NextResponse.json({
    class: cls,
    student,
    modules: mods,
    assessments: ass,
    mySubs: myMap,
    averages: avgByAssess,
    notifications: notifs,
    todo,
  });
}
