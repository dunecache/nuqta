import { describe, expect, it } from "vitest";
import {
  canDecideEnrollment,
  canStudentSubmit,
  isAssignableRole,
  roleChangeAttempted,
  statusOnJoin,
  teacherSignupAllowed,
} from "./rules";

describe("role immutability", () => {
  it("accepts teacher and student roles", () => {
    expect(isAssignableRole("teacher")).toBe(true);
    expect(isAssignableRole("student")).toBe(true);
  });
  it.each(["admin", "", "TEACHER", 42, null, undefined])("rejects role %p", (v) => {
    expect(isAssignableRole(v)).toBe(false);
  });
  it("detects a role-change attempt in an update payload", () => {
    expect(roleChangeAttempted({ role: "teacher" })).toBe(true);
    expect(roleChangeAttempted({ name: "x" })).toBe(false);
  });
});

describe("teacherSignupAllowed", () => {
  it("allows the first teacher when no class owner exists", () => {
    expect(teacherSignupAllowed(false)).toBe(true);
  });
  it("blocks teacher signup once a class owner exists", () => {
    expect(teacherSignupAllowed(true)).toBe(false);
  });
});

describe("statusOnJoin", () => {
  it("new enrollment starts pending", () => {
    expect(statusOnJoin(null)).toBe("pending");
  });
  it("pending stays pending on duplicate join", () => {
    expect(statusOnJoin("pending")).toBe("pending");
  });
  it("approved stays approved on duplicate join", () => {
    expect(statusOnJoin("approved")).toBe("approved");
  });
  it("rejected re-requests back to pending", () => {
    expect(statusOnJoin("rejected")).toBe("pending");
  });
});

describe("canDecideEnrollment", () => {
  it("allows deciding a pending enrollment", () => {
    expect(canDecideEnrollment("pending")).toBe(true);
  });
  it("rejects deciding an approved enrollment", () => {
    expect(canDecideEnrollment("approved")).toBe(false);
  });
  it("rejects deciding a rejected enrollment", () => {
    expect(canDecideEnrollment("rejected")).toBe(false);
  });
});

describe("canStudentSubmit", () => {
  it.each(["missing", "disputed", "pending"])("allows submit from %s", (s) => {
    expect(canStudentSubmit(s)).toBe(true);
  });
  it("allows first submit (no submission yet)", () => {
    expect(canStudentSubmit(null)).toBe(true);
  });
  it.each(["verified", "absent"])("blocks submit from %s", (s) => {
    expect(canStudentSubmit(s)).toBe(false);
  });
});
