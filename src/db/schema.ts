import {
  pgTable,
  uuid,
  text,
  integer,
  numeric,
  timestamp,
  boolean,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

/* ---------- Better Auth core tables (fields per Better Auth core schema docs) ---------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  token: text("token").notNull().unique(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/* ---------- App tables ---------- */

export const classes = pgTable("nuqta_classes", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  level: text("level").notNull(),
  groupName: text("group_name").notNull(),
  teacherName: text("teacher_name").notNull(),
  ownerUserId: text("owner_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const modules = pgTable(
  "nuqta_modules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    nameAr: text("name_ar").notNull().default(""),
    coef: integer("coef").notNull().default(1),
    examWeight: integer("exam_weight").notNull().default(60),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("nuqta_modules_class_idx").on(t.classId)]
);

export const students = pgTable(
  "nuqta_students",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull().default(""),
    approvalStatus: text("approval_status").notNull().default("pending"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("nuqta_students_class_user_unique").on(t.classId, t.userId),
    index("nuqta_students_class_idx").on(t.classId),
    index("nuqta_students_user_idx").on(t.userId),
  ]
);

export const assessments = pgTable(
  "nuqta_assessments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    moduleId: uuid("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    maxScore: numeric("max_score").notNull().default("20"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    lastNudgedAt: timestamp("last_nudged_at"),
  },
  (t) => [
    index("nuqta_assessments_class_idx").on(t.classId),
    index("nuqta_assessments_module_idx").on(t.moduleId),
  ]
);

export const submissions = pgTable(
  "nuqta_submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    assessmentId: uuid("assessment_id")
      .notNull()
      .references(() => assessments.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    typedValue: numeric("typed_value"),
    photoData: text("photo_data"),
    status: text("status").notNull().default("missing"),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("nuqta_sub_unique").on(t.assessmentId, t.studentId),
    index("nuqta_sub_student_idx").on(t.studentId),
    index("nuqta_sub_assess_status_idx").on(t.assessmentId, t.status),
  ]
);

export const notifications = pgTable(
  "nuqta_notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    recipientUserId: text("recipient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").references(() => students.id, {
      onDelete: "cascade",
    }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    kind: text("kind").notNull().default("info"),
    read: boolean("read").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("nuqta_notif_recipient_idx").on(t.recipientUserId, t.createdAt),
    index("nuqta_notif_class_idx").on(t.classId, t.createdAt),
  ]
);

export const pushSubscriptions = pgTable(
  "nuqta_push_subs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull().default(""),
    auth: text("auth").notNull().default(""),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("nuqta_push_user_idx").on(t.userId)]
);

export const reminderLogs = pgTable(
  "nuqta_reminder_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    assessmentId: uuid("assessment_id").references(() => assessments.id, {
      onDelete: "cascade",
    }),
    sentCount: integer("sent_count").notNull().default(0),
    channel: text("channel").notNull().default("inbox"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("nuqta_reminder_class_idx").on(t.classId, t.createdAt)]
);

export type NuqtaStatus = "missing" | "pending" | "verified" | "disputed" | "absent";
export type ApprovalStatus = "pending" | "approved" | "rejected";
