CREATE TABLE "banned_terms" (
	"key" text PRIMARY KEY,
	"term" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"kind" text NOT NULL,
	"actor_id" uuid,
	"target_id" uuid NOT NULL,
	"room_id" text,
	"delta" integer DEFAULT 0 NOT NULL,
	"balance" integer,
	"role" text,
	"until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_pins" (
	"room_id" text PRIMARY KEY,
	"message_id" uuid NOT NULL,
	"pinned_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_rentals" (
	"room_id" text PRIMARY KEY,
	"tenant_id" uuid NOT NULL,
	"daily_points" integer NOT NULL,
	"granted_points" integer DEFAULT 0 NOT NULL,
	"granted_day" text DEFAULT '' NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_sanctions" (
	"room_id" text,
	"person_id" uuid,
	"kind" text,
	"until" timestamp with time zone NOT NULL,
	"by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_sanctions_pkey" PRIMARY KEY("room_id","person_id","kind"),
	CONSTRAINT "room_sanctions_kind_known" CHECK ("kind" in ('kick', 'mute'))
);
--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "role_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "gender" text;--> statement-breakpoint
CREATE INDEX "operations_created" ON "operations" ("created_at");--> statement-breakpoint
CREATE INDEX "operations_target" ON "operations" ("target_id","created_at");--> statement-breakpoint
CREATE INDEX "operations_actor" ON "operations" ("actor_id","created_at");--> statement-breakpoint
CREATE INDEX "room_rentals_tenant" ON "room_rentals" ("tenant_id");--> statement-breakpoint
ALTER TABLE "operations" ADD CONSTRAINT "operations_actor_id_people_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "people"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "operations" ADD CONSTRAINT "operations_target_id_people_id_fkey" FOREIGN KEY ("target_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "room_pins" ADD CONSTRAINT "room_pins_message_id_messages_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "room_pins" ADD CONSTRAINT "room_pins_pinned_by_people_id_fkey" FOREIGN KEY ("pinned_by") REFERENCES "people"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "room_rentals" ADD CONSTRAINT "room_rentals_tenant_id_people_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "room_sanctions" ADD CONSTRAINT "room_sanctions_person_id_people_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "room_sanctions" ADD CONSTRAINT "room_sanctions_by_id_people_id_fkey" FOREIGN KEY ("by_id") REFERENCES "people"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_gender_known" CHECK ("gender" in ('male', 'female'));