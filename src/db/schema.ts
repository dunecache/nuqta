import {
  pgTable,
  uuid,
  text,
  integer,
  numeric,
  timestamp,
  boolean,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const classes = pgTable("nuqta_classes", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  level: text("level").notNull().default("L2"),
  groupName: text("group_name").notNull().default("G3"),
  teacherName: text("teacher_name").notNull().default("Mme Benali"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const modules = pgTable("nuqta_modules", {
  id: uuid("id").defaultRandom().primaryKey(),
  classId: uuid("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  nameAr: text("name_ar").notNull().default(""),
  coef: integer("coef").notNull().default(1),
  examWeight: integer("exam_weight").notNull().default(60),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const students = pgTable("nuqta_students", {
  id: uuid("id").defaultRandom().primaryKey(),
  classId: uuid("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const assessments = pgTable("nuqta_assessments", {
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
});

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
  (t) => [uniqueIndex("nuqta_sub_unique").on(t.assessmentId, t.studentId)]
);

export const notifications = pgTable("nuqta_notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  classId: uuid("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" }),
  studentId: uuid("student_id").references(() => students.id, {
    onDelete: "cascade",
  }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  kind: text("kind").notNull().default("info"),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const pushSubscriptions = pgTable("nuqta_push_subs", {
  id: uuid("id").defaultRandom().primaryKey(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull().default(""),
  auth: text("auth").notNull().default(""),
  studentId: uuid("student_id").references(() => students.id, {
    onDelete: "cascade",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const reminderLogs = pgTable("nuqta_reminder_logs", {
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
});

export type NuqtaStatus = "missing" | "pending" | "verified" | "disputed" | "absent";
