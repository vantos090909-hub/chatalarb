ALTER TABLE "operations" ADD COLUMN "award" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "awards" text[] DEFAULT '{}'::text[] NOT NULL;