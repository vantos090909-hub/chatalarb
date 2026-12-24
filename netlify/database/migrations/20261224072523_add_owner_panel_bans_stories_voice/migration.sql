CREATE SEQUENCE "public"."account_numbers" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 130000001 CACHE 1;--> statement-breakpoint
CREATE TABLE "bans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"ip" text,
	"person_id" uuid,
	"name" text DEFAULT '' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"until" timestamp with time zone,
	"by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lifted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "room_keys" (
	"room_id" text,
	"person_id" uuid,
	"opened" boolean DEFAULT false NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"tried_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "room_keys_pkey" PRIMARY KEY("room_id","person_id")
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"hint" text DEFAULT '' NOT NULL,
	"aliases" text DEFAULT '' NOT NULL,
	"flag" text,
	"vip_only" boolean DEFAULT false NOT NULL,
	"tenant_styles" boolean DEFAULT true NOT NULL,
	"password_hash" text,
	"locked" boolean DEFAULT false NOT NULL,
	"cleared_at" timestamp with time zone,
	"position" integer DEFAULT 1000 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "rooms_category_known" CHECK ("category" in ('public', 'arab', 'world'))
);
--> statement-breakpoint
CREATE TABLE "story_comments" (
	"id" uuid PRIMARY KEY,
	"story_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "voice_seats" (
	"person_id" uuid PRIMARY KEY,
	"room_id" text NOT NULL,
	"session" uuid NOT NULL UNIQUE,
	"speaking" boolean DEFAULT false NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "voice_signals" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "voice_signals_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1 CYCLE),
	"from_session" uuid NOT NULL,
	"to_session" uuid NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN "room_id" text;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN "audience" text DEFAULT 'all' NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "view_once" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "comment_id" uuid;--> statement-breakpoint
ALTER TABLE "operations" ADD COLUMN "note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "account_no" integer DEFAULT nextval('account_numbers') NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "birth_year" integer;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "relation" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "story_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "frame" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "friends_seen_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "news_seen_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "last_ip" text;--> statement-breakpoint
ALTER TABLE "threads" ADD COLUMN "read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "operations" ALTER COLUMN "target_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_account_no_key" UNIQUE("account_no");--> statement-breakpoint
CREATE INDEX "bans_ip" ON "bans" ("ip");--> statement-breakpoint
CREATE INDEX "bans_person" ON "bans" ("person_id");--> statement-breakpoint
CREATE INDEX "notices_comment" ON "notices" ("comment_id");--> statement-breakpoint
CREATE INDEX "people_last_ip" ON "people" ("last_ip");--> statement-breakpoint
CREATE INDEX "story_comments_story" ON "story_comments" ("story_id","created_at");--> statement-breakpoint
CREATE INDEX "story_comments_owner" ON "story_comments" ("owner_id");--> statement-breakpoint
CREATE INDEX "story_comments_author" ON "story_comments" ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "voice_seats_room" ON "voice_seats" ("room_id","seen_at");--> statement-breakpoint
CREATE INDEX "voice_signals_to" ON "voice_signals" ("to_session","id");--> statement-breakpoint
ALTER TABLE "bans" ADD CONSTRAINT "bans_person_id_people_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "bans" ADD CONSTRAINT "bans_by_id_people_id_fkey" FOREIGN KEY ("by_id") REFERENCES "people"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_comment_id_story_comments_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "story_comments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "room_keys" ADD CONSTRAINT "room_keys_person_id_people_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "story_comments" ADD CONSTRAINT "story_comments_owner_id_people_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "story_comments" ADD CONSTRAINT "story_comments_author_id_people_id_fkey" FOREIGN KEY ("author_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "voice_seats" ADD CONSTRAINT "voice_seats_person_id_people_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "operations" DROP CONSTRAINT "operations_target_id_people_id_fkey", ADD CONSTRAINT "operations_target_id_people_id_fkey" FOREIGN KEY ("target_id") REFERENCES "people"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_audience_known" CHECK ("audience" in ('all', 'guests', 'members', 'tenants'));--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_relation_known" CHECK ("relation" in ('single', 'engaged', 'married', 'divorced', 'widowed'));--> statement-breakpoint
ALTER TABLE "notices" DROP CONSTRAINT "notices_kind_known", ADD CONSTRAINT "notices_kind_known" CHECK ("kind" in ('mention', 'friend', 'talk', 'reply', 'comment'));--> statement-breakpoint
ALTER TABLE "people" DROP CONSTRAINT "people_role_known", ADD CONSTRAINT "people_role_known" CHECK ("role" in ('guest', 'member', 'vip', 'moderator', 'admin', 'advisor', 'coowner', 'owner'));