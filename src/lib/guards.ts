import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { db } from "@/db";
import { classes, students } from "@/db/schema";
import { auth } from "@/lib/auth";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "teacher" | "student";
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) {
    return Response.json({ error: e.message }, { status: e.status });
  }
  if (e instanceof ZodError) {
    return Response.json({ error: e.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  console.error(e);
  return Response.json({ error: "Internal error" }, { status: 500 });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const { headers } = await import("next/headers");
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s?.user) return null;
  const role = (s.user as unknown as { role?: unknown }).role;
  if (role !== "teacher" && role !== "student") return null;
  return { id: s.user.id, email: s.user.email, name: s.user.name, role };
}

export async function requireUser(): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) throw new HttpError(401, "Sign-in required");
  return u;
}

export function requireRole(user: SessionUser, role: SessionUser["role"]): void {
  if (user.role !== role) throw new HttpError(403, "Forbidden for your role");
}

export type ClassRow = typeof classes.$inferSelect;
export type EnrollmentRow = typeof students.$inferSelect;

/** The single class in the system; 404 if none created yet, 403 if not the owner. */
export async function getOwnedClass(user: SessionUser): Promise<ClassRow> {
  const rows = await db.select().from(classes).limit(1);
  const cls = rows[0];
  if (!cls) throw new HttpError(404, "No class created yet");
  if (cls.ownerUserId !== user.id) throw new HttpError(403, "Not your class");
  return cls;
}

/** The single class without ownership check (404 if none). */
export async function getTheClass(): Promise<ClassRow> {
  const rows = await db.select().from(classes).limit(1);
  if (!rows[0]) throw new HttpError(404, "No class created yet");
  return rows[0];
}

export async function getEnrollmentForUser(userId: string): Promise<EnrollmentRow | null> {
  const rows = await db
    .select()
    .from(students)
    .where(eq(students.userId, userId))
    .limit(1);
  return rows[0] ?? null;
}

/** Approved enrollment for this user; 403 when missing or not yet approved. */
export async function getApprovedEnrollment(userId: string): Promise<EnrollmentRow> {
  const enrollment = await getEnrollmentForUser(userId);
  if (!enrollment) throw new HttpError(403, "Enrollment required");
  if (enrollment.approvalStatus !== "approved") {
    throw new HttpError(403, "Enrollment not approved yet");
  }
  return enrollment;
}
