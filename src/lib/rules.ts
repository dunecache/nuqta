import type { ApprovalStatus } from "@/db/schema";

export type Role = "teacher" | "student";

/** Only these roles may be assigned at signup; anything else is rejected. */
export function isAssignableRole(v: unknown): v is Role {
  return v === "teacher" || v === "student";
}

/** An update payload attempting to change role (role is immutable after signup). */
export function roleChangeAttempted(data: Record<string, unknown>): boolean {
  return "role" in data;
}

/** Teacher signup is open only until a class owner exists (first-teacher-wins). */
export function teacherSignupAllowed(hasClassOwner: boolean): boolean {
  return !hasClassOwner;
}

/** Enrollment status after a join request: new/rejected → pending; pending/approved unchanged. */
export function statusOnJoin(existing: ApprovalStatus | null): ApprovalStatus {
  if (existing === "approved") return "approved";
  return "pending";
}

/** Teacher approve/reject acts on pending enrollments only (no revoke in v1). */
export function canDecideEnrollment(current: ApprovalStatus): boolean {
  return current === "pending";
}

/** Students may (re)submit only from missing/disputed/pending (or no row yet). */
export function canStudentSubmit(status: string | null): boolean {
  return status === null || status === "missing" || status === "disputed" || status === "pending";
}
