import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  assessments,
  modules,
  reminderLogs,
  students,
  submissions,
} from "@/db/schema";
import {
  errorResponse,
  getOwnedClass,
  requireRole,
  requireUser,
} from "@/lib/guards";
import { notifyUsers, type NotifyItem } from "@/lib/notify";
import { sendPushToUsers } from "@/lib/push";

const nudgeBody = z.object({ moduleId: z.string().uuid().optional() });

/** Owner nudges students with missing/disputed marks (absent skipped). */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    requireRole(user, "teacher");
    const cls = await getOwnedClass(user);
    const { moduleId } = nudgeBody.parse(await req.json().catch(() => ({})));

    const allAss = await db
      .select()
      .from(assessments)
      .where(eq(assessments.classId, cls.id));
    const target = moduleId ? allAss.filter((a) => a.moduleId === moduleId) : allAss;
    const mods = await db
      .select()
      .from(modules)
      .where(eq(modules.classId, cls.id));
    const modName = (id: string) => mods.find((m) => m.id === id)?.name ?? "";

    const approved = await db
      .select({ id: students.id, userId: students.userId })
      .from(students)
      .where(and(eq(students.classId, cls.id), eq(students.approvalStatus, "approved")));
    const userByStudent = new Map(approved.map((s) => [s.id, s.userId]));

    const items: NotifyItem[] = [];
    const notifiedUserIds = new Set<string>();
    let perAssessCount = 0;

    if (target.length) {
      const rel = await db
        .select()
        .from(submissions)
        .where(
          and(
            inArray(submissions.assessmentId, target.map((a) => a.id)),
            inArray(submissions.status, ["missing", "disputed"])
          )
        );
      const byAssess = new Map<string, typeof rel>();
      for (const s of rel) {
        const arr = byAssess.get(s.assessmentId) ?? [];
        arr.push(s);
        byAssess.set(s.assessmentId, arr);
      }
      for (const a of target) {
        const subs = byAssess.get(a.id) ?? [];
        const valid = subs.filter((s) => userByStudent.has(s.studentId));
        if (!valid.length) continue;
        perAssessCount += valid.length;
        for (const s of valid) {
          const userId = userByStudent.get(s.studentId)!;
          notifiedUserIds.add(userId);
          items.push({
            userId,
            classId: cls.id,
            studentId: s.studentId,
            title: `${cls.teacherName}: ${a.name} is still missing`,
            body: `Please add your ${modName(a.moduleId)} · ${a.name} mark on Nuqta with a photo of the paper.`,
            kind: "nudge",
          });
        }
        await db
          .update(assessments)
          .set({ lastNudgedAt: new Date() })
          .where(eq(assessments.id, a.id));
      }
    }

    await notifyUsers(items);
    await sendPushToUsers([...notifiedUserIds], {
      title: `${cls.teacherName}: marks still missing`,
      body: "Please add your missing marks on Nuqta with a photo of the paper.",
    });

    await db.insert(reminderLogs).values({
      classId: cls.id,
      assessmentId: target.length === 1 ? target[0].id : null,
      sentCount: notifiedUserIds.size,
      channel: "inbox+push",
    });

    const scope = moduleId ? modName(moduleId) : cls.name;
    const text = `Nuqta · ${cls.code} — Please add your ${scope} marks with photo proof. Open Nuqta → scan → type the mark. (${notifiedUserIds.size} students missing)`;
    const textFr = `Nuqta · ${cls.code} — Ajoutez vos notes ${scope} avec photo de la copie. Ouvrez Nuqta → scannez → tapez la note. (${notifiedUserIds.size} étudiants concernés)`;
    const textAr = `نقطة · ${cls.code} — أضف نقاط ${scope} مع صورة الورقة. افتح نقطة ← صوّر ← اكتب النقطة. (${notifiedUserIds.size} طلاب)`;

    return Response.json({
      ok: true,
      studentsNotified: notifiedUserIds.size,
      submissionsMissing: perAssessCount,
      reminderText: text,
      reminderTextFr: textFr,
      reminderTextAr: textAr,
      skippedAbsent: true,
      autoNote: "Auto reminders run after 2 and 5 days, skipping absent students.",
    });
  } catch (e) {
    return errorResponse(e);
  }
}
