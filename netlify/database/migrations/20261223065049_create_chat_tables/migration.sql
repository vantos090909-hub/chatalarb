CREATE TABLE "friendships" (
	"requester_id" uuid,
	"addressee_id" uuid,
	"accepted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "friendships_pkey" PRIMARY KEY("requester_id","addressee_id")
);
--> statement-breakpoint
CREATE TABLE "ignores" (
	"owner_id" uuid,
	"target_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ignores_pkey" PRIMARY KEY("owner_id","target_id")
);
--> statement-breakpoint
CREATE TABLE "media" (
	"id" uuid PRIMARY KEY,
	"owner_id" uuid NOT NULL,
	"recipient_id" uuid,
	"purpose" text NOT NULL,
	"kind" text NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"chunks" integer NOT NULL,
	"uploaded" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY,
	"room_id" text,
	"sender_id" uuid NOT NULL,
	"recipient_id" uuid,
	"kind" text DEFAULT 'text' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"media_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "messages_one_destination" CHECK (("room_id" is null) <> ("recipient_id" is null))
);
--> statement-breakpoint
CREATE TABLE "people" (
	"id" uuid PRIMARY KEY,
	"role" text DEFAULT 'member' NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"guest_token_hash" text UNIQUE,
	"dm_closed" boolean DEFAULT false NOT NULL,
	"block_media" boolean DEFAULT false NOT NULL,
	"hide_friends" boolean DEFAULT false NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"song_media_id" uuid,
	"song_title" text DEFAULT '' NOT NULL,
	"story_text" text DEFAULT '' NOT NULL,
	"story_media_id" uuid,
	"story_at" timestamp with time zone,
	"room_id" text,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "people_points_not_negative" CHECK ("points" >= 0),
	CONSTRAINT "people_role_known" CHECK ("role" in ('guest', 'member', 'vip', 'moderator', 'admin', 'owner'))
);
--> statement-breakpoint
CREATE TABLE "threads" (
	"owner_id" uuid,
	"peer_id" uuid,
	"unread" integer DEFAULT 0 NOT NULL,
	"preview" text DEFAULT '' NOT NULL,
	"closed" boolean DEFAULT false NOT NULL,
	"last_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cleared_at" timestamp with time zone,
	CONSTRAINT "threads_pkey" PRIMARY KEY("owner_id","peer_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "friendships_pair" ON "friendships" (least("requester_id", "addressee_id"),greatest("requester_id", "addressee_id"));--> statement-breakpoint
CREATE INDEX "friendships_addressee" ON "friendships" ("addressee_id");--> statement-breakpoint
CREATE INDEX "media_owner" ON "media" ("owner_id","created_at");--> statement-breakpoint
CREATE INDEX "messages_room" ON "messages" ("room_id","changed_at");--> statement-breakpoint
CREATE INDEX "messages_private" ON "messages" ("sender_id","recipient_id","changed_at");--> statement-breakpoint
CREATE INDEX "messages_sender" ON "messages" ("sender_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "people_member_name" ON "people" ("name_key") WHERE "role" <> 'guest';--> statement-breakpoint
CREATE INDEX "people_last_seen" ON "people" ("last_seen_at");--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_requester_id_people_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_addressee_id_people_id_fkey" FOREIGN KEY ("addressee_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "ignores" ADD CONSTRAINT "ignores_owner_id_people_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "ignores" ADD CONSTRAINT "ignores_target_id_people_id_fkey" FOREIGN KEY ("target_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_owner_id_people_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_recipient_id_people_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_people_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_recipient_id_people_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_media_id_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_owner_id_people_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_peer_id_people_id_fkey" FOREIGN KEY ("peer_id") REFERENCES "people"("id") ON DELETE CASCADE;