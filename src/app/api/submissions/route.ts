import { NextResponse } from "next/server";
import { db } from "@/db";
import { assessments, notifications, submissions } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  await ensureSeed();
  const b = await req.json().catch(() => ({}));
  const { assessmentId, studentId, value, photoData } = b;
  if (!assessmentId || !studentId) return NextResponse.json({ error: "missing ids" }, { status: 400 });
  const aRows = await db.select().from(assessments).where(eq(assessments.id, assessmentId)).limit(1);
  const assess = aRows[0];
  if (!assess) return NextResponse.json({ error: "assessment not found" }, { status: 404 });
  const max = Number(assess.maxScore);
  const v = Number(value);
  if (!Number.isFinite(v) || v < 0 || v > max) return NextResponse.json({ error: `Mark must be between 0 and ${max}` }, { status: 400 });

  const existing = await db.select().from(submissions);
  const found = existing.find((s) => s.assessmentId === assessmentId && s.studentId === studentId);

  const photo = typeof photoData === "string" && photoData.startsWith("data:image") ? photoData.slice(0, 900_000) : found?.photoData ?? null;

  if (found) {
    await db
      .update(submissions)
      .set({ typedValue: String(v), photoData: photo, status: "pending", note: "", updatedAt: new Date() })
      .where(eq(submissions.id, found.id));
  } else {
    await db.insert(submissions).values({ assessmentId, studentId, typedValue: String(v), photoData: photo, status: "pending" });
  }
  return NextResponse.json({ ok: true, status: "pending" });
}

export async function PATCH(req: Request) {
  await ensureSeed();
  const b = await req.json().catch(() => ({}));
  const { id, action } = b as { id: string; action: string };
  if (!id || !action) return NextResponse.json({ error: "missing" }, { status: 400 });
  const rows = await db.select().from(submissions).where(eq(submissions.id, id)).limit(1);
  const sub = rows[0];
  if (!sub) return NextResponse.json({ error: "not found" }, { status: 404 });

  if (action === "verify") {
    await db.update(submissions).set({ status: "verified", updatedAt: new Date() }).where(eq(submissions.id, id));
  } else if (action === "dispute") {
    await db.update(submissions).set({ status: "disputed", typedValue: null, photoData: null, updatedAt: new Date() }).where(eq(submissions.id, id));
    const aRows = await db.select().from(assessments).where(eq(assessments.id, sub.assessmentId)).limit(1);
    if (aRows[0]) {
      await db.insert(notifications).values({
        classId: aRows[0].classId,
        studentId: sub.studentId,
        title: `${aRows[0].name} was not accepted`,
        body: "Your teacher could not read the photo. Please scan it again.",
        kind: "disputed",
      });
    }
  } else if (action === "absent") {
    await db.update(submissions).set({ status: "absent", typedValue: null, photoData: null, updatedAt: new Date() }).where(eq(submissions.id, id));
  } else if (action === "clear") {
    await db.update(submissions).set({ status: "missing", typedValue: null, photoData: null, updatedAt: new Date() }).where(eq(submissions.id, id));
  } else {
    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}

export async function GET(req: Request) {
  await ensureSeed();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const rows = await db.select().from(submissions).where(eq(submissions.id, id)).limit(1);
  if (!rows[0]) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ submission: rows[0] });
}
