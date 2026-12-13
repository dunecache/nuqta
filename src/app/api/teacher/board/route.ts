import { NextResponse } from "next/server";
import { db } from "@/db";
import { assessments, classes, modules, reminderLogs, students, submissions } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";
import { eq, desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureSeed();
  const { searchParams } = new URL(req.url);
  const classId = searchParams.get("classId") || "";
  if (!classId) return NextResponse.json({ error: "classId required" }, { status: 400 });

  const cRows = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
  if (!cRows[0]) return NextResponse.json({ error: "class not found" }, { status: 404 });

  const mods = await db.select().from(modules).where(eq(modules.classId, classId));
  const studs = await db.select().from(students).where(eq(students.classId, classId));
  const ass = await db.select().from(assessments).where(eq(assessments.classId, classId));
  const subs = await db.select().from(submissions);
  const relAssessIds = new Set(ass.map((a) => a.id));
  const relSubs = subs.filter((s) => relAssessIds.has(s.assessmentId));

  const grid: Record<string, { status: string; value: number | null; hasPhoto: boolean; id: string; updatedAt: string }> = {};
  for (const s of relSubs) {
    grid[`${s.assessmentId}:${s.studentId}`] = {
      status: s.status,
      value: s.typedValue != null ? Number(s.typedValue) : null,
      hasPhoto: !!s.photoData,
      id: s.id,
      updatedAt: String(s.updatedAt),
    };
  }

  const stats = ass.map((a) => {
    const rel = relSubs.filter((s) => s.assessmentId === a.id);
    const expected = rel.filter((s) => s.status !== "absent").length || rel.length;
    const done = rel.filter((s) => s.status === "verified" || s.status === "pending").length;
    const vs = rel.filter((s) => s.status === "verified" && s.typedValue != null).map((s) => Number(s.typedValue));
    const ageDays = Math.floor((Date.now() - new Date(a.createdAt).getTime()) / 86400000);
    return {
      id: a.id,
      done,
      expected,
      avg: vs.length ? vs.reduce((x, y) => x + y, 0) / vs.length : null,
      pending: rel.filter((s) => s.status === "pending").length,
      missing: rel.filter((s) => s.status === "missing" || s.status === "disputed").length,
      ageDays,
      autoDue: ageDays >= 2,
    };
  });

  const pendingQueue = relSubs
    .filter((s) => s.status === "pending")
    .sort((a, b) => +new Date(a.updatedAt) - +new Date(b.updatedAt))
    .map((s) => ({
      id: s.id,
      assessmentId: s.assessmentId,
      studentId: s.studentId,
      value: s.typedValue != null ? Number(s.typedValue) : null,
      photo: s.photoData,
      updatedAt: s.updatedAt,
      studentName: studs.find((x) => x.id === s.studentId)?.name ?? "?",
      assessment: ass.find((x) => x.id === s.assessmentId),
    }));

  const logs = await db
    .select()
    .from(reminderLogs)
    .where(eq(reminderLogs.classId, classId))
    .orderBy(desc(reminderLogs.createdAt))
    .limit(10);

  return NextResponse.json({
    class: cRows[0],
    modules: mods,
    students: studs,
    assessments: ass,
    grid,
    stats,
    pendingQueue,
    logs,
  });
}
