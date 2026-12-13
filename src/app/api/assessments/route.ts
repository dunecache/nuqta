import { NextResponse } from "next/server";
import { db } from "@/db";
import { assessments, notifications, students, submissions } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  await ensureSeed();
  const b = await req.json().catch(() => ({}));
  const { classId, moduleId, kind, name, maxScore } = b;
  if (!classId || !moduleId || !name) return NextResponse.json({ error: "missing fields" }, { status: 400 });
  const max = Math.min(100, Math.max(1, Number(maxScore) || 20));
  const [row] = await db
    .insert(assessments)
    .values({ classId, moduleId, kind: String(kind || "Interro"), name: String(name).slice(0, 40), maxScore: String(max) })
    .returning();
  const studs = await db.select().from(students).where(eq(students.classId, classId));
  for (const s of studs) {
    await db.insert(submissions).values({ assessmentId: row.id, studentId: s.id, status: "missing" }).onConflictDoNothing();
  }
  await db.insert(notifications).values({
    classId,
    studentId: null,
    title: `${row.name} is open`,
    body: `Snap your paper and type the mark (out of ${max}). Photo proof is required.`,
    kind: "assessment",
  });
  return NextResponse.json({ assessment: row, notified: studs.length });
}
