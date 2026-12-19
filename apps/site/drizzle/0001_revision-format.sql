ALTER TABLE "revisions" ADD COLUMN "format" text DEFAULT 'html' NOT NULL;--> statement-breakpoint
ALTER TABLE "revisions" ADD COLUMN "renderer" text;