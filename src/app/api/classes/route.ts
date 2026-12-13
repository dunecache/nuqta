import { NextResponse } from "next/server";
import { db } from "@/db";
import { assessments, classes, modules, notifications, students, submissions } from "@/db/schema";
import { ensureSeed, getClassByCode } from "@/lib/seed";
import { eq, and, isNull, or, desc } from "drizzle-orm";

export async function GET(req: Request) {
  await ensureSeed();
  const { searchParams } = new URL(req.url);
  const code = (searchParams.get("code") || "").toUpperCase();
  if (!code) return NextResponse.json({ error: "code required" }, { status: 400 });
  const cls = await getClassByCode(code);
  if (!cls) return NextResponse.json({ error: "class not found" }, { status: 404 });
  const mods = await db.select().from(modules).where(eq(modules.classId, cls.id));
  const studs = await db.select({ id: students.id }).from(students).where(eq(students.classId, cls.id));
  const ass = await db.select({ id: assessments.id }).from(assessments).where(eq(assessments.classId, cls.id));
  return NextResponse.json({ class: cls, modules: mods, studentCount: studs.length, assessmentCount: ass.length });
}

export async function POST(req: Request) {
  await ensureSeed();
  const body = await req.json().catch(() => ({}));
  const code = String(body.code || "").toUpperCase().trim();
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  if (!code || !name) return NextResponse.json({ error: "code + name required" }, { status: 400 });
  const cls = await getClassByCode(code);
  if (!cls) return NextResponse.json({ error: "Invalid class code" }, { status: 404 });

  // find existing by email or name
  const all = await db.select().from(students).where(eq(students.classId, cls.id));
  let found = all.find((s) => email && s.email === email) ?? all.find((s) => s.name.toLowerCase() === name.toLowerCase());
  if (!found) {
    const [row] = await db.insert(students).values({ classId: cls.id, name, email }).returning();
    found = row;
    // create missing submissions for every assessment
    const ass = await db.select().from(assessments).where(eq(assessments.classId, cls.id));
    for (const a of ass) {
      await db.insert(submissions).values({ assessmentId: a.id, studentId: found.id, status: "missing" }).onConflictDoNothing();
    }
    await db.insert(notifications).values({
      classId: cls.id,
      studentId: found.id,
      title: `Welcome to ${cls.name} · ${cls.level} ${cls.groupName}`,
      body: "Add your open marks — start with the oldest one.",
      kind: "welcome",
    });
  }
  const mods = await db.select().from(modules).where(eq(modules.classId, cls.id));
  return NextResponse.json({ class: cls, student: found, modules: mods });
}
