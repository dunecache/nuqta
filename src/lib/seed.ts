import { db } from "@/db";
import {
  assessments,
  classes,
  modules,
  notifications,
  students,
  submissions,
} from "@/db/schema";
import { eq } from "drizzle-orm";

const DEMO_CODE = "NQ-L2G3";

export async function ensureSeed() {
  const existing = await db.select({ id: classes.id }).from(classes).limit(1);
  if (existing.length > 0) return;

  const [cls] = await db
    .insert(classes)
    .values({
      code: DEMO_CODE,
      name: "Computer Science",
      level: "L2",
      groupName: "G3",
      teacherName: "Mme Benali",
    })
    .returning();

  const modsSeed = [
    { name: "Algorithms", nameAr: "الخوارزميات", coef: 4 },
    { name: "Databases", nameAr: "قواعد البيانات", coef: 3 },
    { name: "Analysis", nameAr: "التحليل", coef: 3 },
  ];
  const modRows = [];
  for (const m of modsSeed) {
    const [row] = await db
      .insert(modules)
      .values({ classId: cls.id, ...m, examWeight: 60 })
      .returning();
    modRows.push(row);
  }

  const names = [
    "Yacine Brahimi",
    "Amina Khelifi",
    "Sofiane Haddad",
    "Lina Meziane",
    "Walid Saadi",
    "Nour Belkacem",
    "Rayan Toumi",
    "Imene Ziani",
  ];
  const studentRows = [];
  for (const [i, name] of names.entries()) {
    const [row] = await db
      .insert(students)
      .values({
        classId: cls.id,
        name,
        email: `${name.split(" ")[0].toLowerCase()}@example.com`,
      })
      .returning();
    studentRows.push(row);
    void i;
  }

  const assessSeed: { mod: number; kind: string; name: string; daysAgo: number }[] = [
    { mod: 0, kind: "TD", name: "TD 1", daysAgo: 21 },
    { mod: 0, kind: "Interro", name: "Interro 1", daysAgo: 14 },
    { mod: 0, kind: "Interro", name: "Interro 2", daysAgo: 2 },
    { mod: 1, kind: "TD", name: "TD 1", daysAgo: 18 },
    { mod: 1, kind: "Interro", name: "Interro 1", daysAgo: 6 },
    { mod: 1, kind: "Exam", name: "Exam", daysAgo: 1 },
    { mod: 2, kind: "TD", name: "TD 1", daysAgo: 12 },
    { mod: 2, kind: "Interro", name: "Interro 1", daysAgo: 4 },
  ];

  const assessRows = [];
  for (const a of assessSeed) {
    const created = new Date(Date.now() - a.daysAgo * 86400000);
    const [row] = await db
      .insert(assessments)
      .values({
        classId: cls.id,
        moduleId: modRows[a.mod].id,
        kind: a.kind,
        name: a.name,
        maxScore: "20",
        createdAt: created,
      })
      .returning();
    assessRows.push(row);
  }

  // varied demo marks, pattern like the mockup
  for (let j = 0; j < assessRows.length; j++) {
    for (let i = 0; i < studentRows.length; i++) {
      // keep demo student (index 0) mostly missing/pending so the loop is visible
      let status: string;
      let val: string | null;
      if (i === 0) {
        if (j === 0) { status = "verified"; val = "13"; }
        else if (j === 1) { status = "verified"; val = "9.5"; }
        else if (j === 2) { status = "missing"; val = null; }
        else if (j === 3) { status = "verified"; val = "14"; }
        else if (j === 4) { status = "missing"; val = null; }
        else if (j === 5) { status = "missing"; val = null; }
        else if (j === 6) { status = "pending"; val = "8"; }
        else { status = "verified"; val = "7"; }
      } else {
        const pick = (i * 3 + j) % 8;
        status = ["verified", "verified", "pending", "verified", "missing", "verified", "verified", "absent"][pick];
        val = status === "missing" || status === "absent" ? null : String(6 + ((i * 7 + j * 5) % 23) / 2);
      }
      await db.insert(submissions).values({
        assessmentId: assessRows[j].id,
        studentId: studentRows[i].id,
        typedValue: val,
        photoData: null,
        status,
      });
    }
  }

  await db.insert(notifications).values([
    {
      classId: cls.id,
      studentId: null,
      title: "Interro 2 · Algorithms is open",
      body: "Snap your paper and type the mark. Photo proof is required.",
      kind: "assessment",
    },
    {
      classId: cls.id,
      studentId: studentRows[0].id,
      title: "Databases · Exam marks are open",
      body: "Add yours — the simulator will tell you what you need to pass.",
      kind: "assessment",
    },
  ]);
}

export async function getClassByCode(code: string) {
  const rows = await db.select().from(classes).where(eq(classes.code, code.trim().toUpperCase()));
  return rows[0] ?? null;
}
