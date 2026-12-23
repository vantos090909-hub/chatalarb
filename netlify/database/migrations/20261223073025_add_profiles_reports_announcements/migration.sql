CREATE TABLE "announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"reporter_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"source" text NOT NULL,
	"room_id" text,
	"reason" text DEFAULT '' NOT NULL,
	"messages" jsonb NOT NULL,
	"media_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid
);
--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "room_id" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "sound_on" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "name_color" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "text_color" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "country" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "avatar_media_id" uuid;--> statement-breakpoint
CREATE INDEX "announcements_created" ON "announcements" ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "reports_open" ON "reports" ("reporter_id","target_id","source") WHERE "resolved_at" is null;--> statement-breakpoint
CREATE INDEX "reports_created" ON "reports" ("created_at");--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_author_id_people_id_fkey" FOREIGN KEY ("author_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_people_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_target_id_people_id_fkey" FOREIGN KEY ("target_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_resolved_by_people_id_fkey" FOREIGN KEY ("resolved_by") REFERENCES "people"("id") ON DELETE SET NULL;