import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { db } from "@/db";
import { account, classes, session, user, verification } from "@/db/schema";
import { isAssignableRole, roleChangeAttempted, teacherSignupAllowed } from "@/lib/rules";

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  rateLimit: { enabled: true },
  user: {
    additionalFields: {
      role: { type: "string", required: true, input: true },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (u) => {
          const role = (u as unknown as { role?: unknown }).role;
          if (!isAssignableRole(role)) {
            throw new APIError("BAD_REQUEST", {
              message: "Role must be teacher or student",
            });
          }
          if (role === "teacher") {
            const existing = await db
              .select({ id: classes.id })
              .from(classes)
              .limit(1);
            if (!teacherSignupAllowed(existing.length > 0)) {
              throw new APIError("FORBIDDEN", {
                message: "A teacher account already exists for this class",
              });
            }
          }
          return { data: u };
        },
      },
      update: {
        before: async (data) => {
          if (roleChangeAttempted(data as unknown as Record<string, unknown>)) {
            throw new APIError("FORBIDDEN", {
              message: "Role cannot be changed after signup",
            });
          }
          return { data };
        },
      },
    },
  },
});
