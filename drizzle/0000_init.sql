CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nuqta_assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"max_score" numeric DEFAULT '20' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"last_nudged_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "nuqta_classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"level" text NOT NULL,
	"group_name" text NOT NULL,
	"teacher_name" text NOT NULL,
	"owner_user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "nuqta_classes_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "nuqta_modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"name" text NOT NULL,
	"name_ar" text DEFAULT '' NOT NULL,
	"coef" integer DEFAULT 1 NOT NULL,
	"exam_weight" integer DEFAULT 60 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nuqta_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"recipient_user_id" text NOT NULL,
	"student_id" uuid,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"kind" text DEFAULT 'info' NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nuqta_push_subs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text DEFAULT '' NOT NULL,
	"auth" text DEFAULT '' NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "nuqta_push_subs_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "nuqta_reminder_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"assessment_id" uuid,
	"sent_count" integer DEFAULT 0 NOT NULL,
	"channel" text DEFAULT 'inbox' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"user_id" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "nuqta_students" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"approval_status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nuqta_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assessment_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"typed_value" numeric,
	"photo_data" text,
	"status" text DEFAULT 'missing' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_assessments" ADD CONSTRAINT "nuqta_assessments_class_id_nuqta_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."nuqta_classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_assessments" ADD CONSTRAINT "nuqta_assessments_module_id_nuqta_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."nuqta_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_classes" ADD CONSTRAINT "nuqta_classes_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_modules" ADD CONSTRAINT "nuqta_modules_class_id_nuqta_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."nuqta_classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_notifications" ADD CONSTRAINT "nuqta_notifications_class_id_nuqta_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."nuqta_classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_notifications" ADD CONSTRAINT "nuqta_notifications_recipient_user_id_user_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_notifications" ADD CONSTRAINT "nuqta_notifications_student_id_nuqta_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."nuqta_students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_push_subs" ADD CONSTRAINT "nuqta_push_subs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_reminder_logs" ADD CONSTRAINT "nuqta_reminder_logs_class_id_nuqta_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."nuqta_classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_reminder_logs" ADD CONSTRAINT "nuqta_reminder_logs_assessment_id_nuqta_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."nuqta_assessments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_students" ADD CONSTRAINT "nuqta_students_class_id_nuqta_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."nuqta_classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_students" ADD CONSTRAINT "nuqta_students_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_submissions" ADD CONSTRAINT "nuqta_submissions_assessment_id_nuqta_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."nuqta_assessments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nuqta_submissions" ADD CONSTRAINT "nuqta_submissions_student_id_nuqta_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."nuqta_students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "nuqta_assessments_class_idx" ON "nuqta_assessments" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "nuqta_assessments_module_idx" ON "nuqta_assessments" USING btree ("module_id");--> statement-breakpoint
CREATE INDEX "nuqta_modules_class_idx" ON "nuqta_modules" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "nuqta_notif_recipient_idx" ON "nuqta_notifications" USING btree ("recipient_user_id","created_at");--> statement-breakpoint
CREATE INDEX "nuqta_notif_class_idx" ON "nuqta_notifications" USING btree ("class_id","created_at");--> statement-breakpoint
CREATE INDEX "nuqta_push_user_idx" ON "nuqta_push_subs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "nuqta_reminder_class_idx" ON "nuqta_reminder_logs" USING btree ("class_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "nuqta_students_class_user_unique" ON "nuqta_students" USING btree ("class_id","user_id");--> statement-breakpoint
CREATE INDEX "nuqta_students_class_idx" ON "nuqta_students" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "nuqta_students_user_idx" ON "nuqta_students" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "nuqta_sub_unique" ON "nuqta_submissions" USING btree ("assessment_id","student_id");--> statement-breakpoint
CREATE INDEX "nuqta_sub_student_idx" ON "nuqta_submissions" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "nuqta_sub_assess_status_idx" ON "nuqta_submissions" USING btree ("assessment_id","status");