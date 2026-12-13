import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assessments, modules } from "@/db/schema";
import {
  HttpError,
  errorResponse,
  getOwnedClass,
  requireRole,
  requireUser,
} from "@/lib/guards";

export const dynamic = "force-dynamic";

const createBody = z.object({
  name: z.string().trim().min(1).max(60),
  nameAr: z.string().trim().max(60).optional(),
  coef: z.number().int().min(1).max(20).optional(),
  examWeight: z.number().int().min(0).max(100).optional(),
});

const patchBody = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(60).optional(),
  nameAr: z.string().trim().max(60).optional(),
  coef: z.number().int().min(1).max(20).optional(),
  examWeight: z.number().int().min(0).max(100).optional(),
});

const deleteBody = z.object({ id: z.string().uuid() });

async function ownedModule(id: string, classId: string) {
  const rows = await db
    .select()
    .from(modules)
    .where(and(eq(modules.id, id), eq(modules.classId, classId)))
    .limit(1);
  if (!rows[0]) throw new HttpError(404, "Module not found");
  return rows[0];
}

export async function GET() {
  try {
    const user = await requireUser();
    requireRole(user, "teacher");
    const cls = await getOwnedClass(user);
    const rows = await db
      .select()
      .from(modules)
      .where(eq(modules.classId, cls.id));
    return Response.json({ modules: rows });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    requireRole(user, "teacher");
    const cls = await getOwnedClass(user);
    const body = createBody.parse(await req.json());
    const [row] = await db
      .insert(modules)
      .values({
        classId: cls.id,
        name: body.name,
        nameAr: body.nameAr ?? "",
        coef: body.coef ?? 1,
        examWeight: body.examWeight ?? 60,
      })
      .returning();
    return Response.json({ module: row }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    requireRole(user, "teacher");
    const cls = await getOwnedClass(user);
    const body = patchBody.parse(await req.json());
    await ownedModule(body.id, cls.id);
    const set: Record<string, unknown> = {};
    if (body.name !== undefined) set.name = body.name;
    if (body.nameAr !== undefined) set.nameAr = body.nameAr;
    if (body.coef !== undefined) set.coef = body.coef;
    if (body.examWeight !== undefined) set.examWeight = body.examWeight;
    if (Object.keys(set).length) {
      await db.update(modules).set(set).where(eq(modules.id, body.id));
    }
    const [row] = await db
      .select()
      .from(modules)
      .where(eq(modules.id, body.id))
      .limit(1);
    return Response.json({ module: row });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireUser();
    requireRole(user, "teacher");
    const cls = await getOwnedClass(user);
    const { id } = deleteBody.parse(await req.json());
    await ownedModule(id, cls.id);
    const existing = await db
      .select({ id: assessments.id })
      .from(assessments)
      .where(eq(assessments.moduleId, id))
      .limit(1);
    if (existing.length) {
      throw new HttpError(409, "Module has assessments — cannot delete");
    }
    await db.delete(modules).where(eq(modules.id, id));
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
