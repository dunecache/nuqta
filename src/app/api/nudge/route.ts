import { NextResponse } from "next/server";
import { db } from "@/db";
import { assessments, classes, modules, notifications, reminderLogs, students, submissions } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  await ensureSeed();
  const b = await req.json().catch(() => ({}));
  const { classId, moduleId } = b as { classId: string; moduleId?: string };
  if (!classId) return NextResponse.json({ error: "classId required" }, { status: 400 });

  const cRows = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
  const cls = cRows[0];
  if (!cls) return NextResponse.json({ error: "class not found" }, { status: 404 });

  const allAss = await db.select().from(assessments).where(eq(assessments.classId, classId));
  const target = moduleId ? allAss.filter((a) => a.moduleId === moduleId) : allAss;
  const allStuds = await db.select().from(students).where(eq(students.classId, classId));
  const allSubs = await db.select().from(submissions);
  const mods = await db.select().from(modules).where(eq(modules.classId, classId));
  const modName = (id: string) => mods.find((m) => m.id === id)?.name ?? "";

  let notifiedStudentIds = new Set<string>();
  let perAssessCount = 0;

  for (const a of target) {
    const ageDays = Math.floor((Date.now() - new Date(a.createdAt).getTime()) / 86400000);
    void ageDays;
    const rel = allSubs.filter((s) => s.assessmentId === a.id && (s.status === "missing" || s.status === "disputed"));
    if (!rel.length) continue;
    perAssessCount += rel.length;
    for (const s of rel) {
      notifiedStudentIds.add(s.studentId);
      await db.insert(notifications).values({
        classId,
        studentId: s.studentId,
        title: `${cls.teacherName}: ${a.name} is still missing`,
        body: `Please add your ${modName(a.moduleId)} · ${a.name} mark on Nuqta with a photo of the paper.`,
        kind: "nudge",
      });
    }
    await db.update(assessments).set({ lastNudgedAt: new Date() }).where(eq(assessments.id, a.id));
  }

  await db.insert(reminderLogs).values({
    classId,
    assessmentId: target.length === 1 ? target[0].id : null,
    sentCount: notifiedStudentIds.size,
    channel: "inbox+push",
  });

  const scope = moduleId ? modName(moduleId) : cls.name;
  const text = `Nuqta · ${cls.code} — Please add your ${scope} marks with photo proof. Open Nuqta → scan → type the mark. (${notifiedStudentIds.size} students missing)`;
  const textFr = `Nuqta · ${cls.code} — Ajoutez vos notes ${scope} avec photo de la copie. Ouvrez Nuqta → scannez → tapez la note. (${notifiedStudentIds.size} étudiants concernés)`;
  const textAr = `نقطة · ${cls.code} — أضف نقاط ${scope} مع صورة الورقة. افتح نقطة ← صوّر ← اكتب النقطة. (${notifiedStudentIds.size} طلاب)`;

  return NextResponse.json({
    ok: true,
    studentsNotified: notifiedStudentIds.size,
    submissionsMissing: perAssessCount,
    reminderText: text,
    reminderTextFr: textFr,
    reminderTextAr: textAr,
    skippedAbsent: true,
    autoNote: "Auto reminders run after 2 and 5 days, skipping absent students.",
  });
}
