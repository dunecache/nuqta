import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ??= "postgresql://u:p@127.0.0.1:5432/nuqta_test";
process.env.BETTER_AUTH_SECRET ??= "unit-test-secret-unit-test-secret!!";

const { HttpError, errorResponse, requireRole } = await import("./guards");

describe("errorResponse", () => {
  it("maps HttpError to its status and message", async () => {
    const r = errorResponse(new HttpError(403, "Not your class"));
    expect(r.status).toBe(403);
    await expect(r.clone().json()).resolves.toMatchObject({ error: "Not your class" });
  });
  it("maps zod validation errors to 400", async () => {
    const { z } = await import("zod");
    const parsed = z.object({ code: z.string().min(1) }).safeParse({});
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const r = errorResponse(parsed.error);
    expect(r.status).toBe(400);
  });
  it("maps unknown errors to 500 without leaking details", async () => {
    const r = errorResponse(new Error("db connection string leaked"));
    expect(r.status).toBe(500);
    const body = await r.clone().json();
    expect(body.error).toBe("Internal error");
  });
});

describe("requireRole", () => {
  const teacher = { id: "1", email: "t@x.dz", name: "T", role: "teacher" as const };
  it("allows matching role", () => {
    expect(() => requireRole(teacher, "teacher")).not.toThrow();
  });
  it("throws 403 for mismatched role", () => {
    expect(() => requireRole(teacher, "student")).toThrowError(HttpError);
    try {
      requireRole(teacher, "student");
    } catch (e) {
      expect((e as InstanceType<typeof HttpError>).status).toBe(403);
    }
  });
});
