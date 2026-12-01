CREATE TABLE "keys" (
	"id" serial PRIMARY KEY NOT NULL,
	"set_id" integer NOT NULL,
	"prefix" text NOT NULL,
	"hash" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "keys_prefix_unique" UNIQUE("prefix")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"product" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "revisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"version_id" integer NOT NULL,
	"number" integer NOT NULL,
	"key_id" integer NOT NULL,
	"files" integer NOT NULL,
	"bytes" bigint NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "revisions_versionId_number_unique" UNIQUE("version_id","number")
);
--> statement-breakpoint
CREATE TABLE "sets" (
	"id" serial PRIMARY KEY NOT NULL,
	"product" text NOT NULL,
	"set" text NOT NULL,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sets_product_set_unique" UNIQUE("product","set")
);
--> statement-breakpoint
CREATE TABLE "versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"set_id" integer NOT NULL,
	"version" text NOT NULL,
	"prerelease" boolean NOT NULL,
	"current_revision" integer NOT NULL,
	"first_published_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "versions_setId_version_unique" UNIQUE("set_id","version")
);
--> statement-breakpoint
ALTER TABLE "keys" ADD CONSTRAINT "keys_set_id_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."sets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revisions" ADD CONSTRAINT "revisions_version_id_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revisions" ADD CONSTRAINT "revisions_key_id_keys_id_fk" FOREIGN KEY ("key_id") REFERENCES "public"."keys"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sets" ADD CONSTRAINT "sets_product_products_product_fk" FOREIGN KEY ("product") REFERENCES "public"."products"("product") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versions" ADD CONSTRAINT "versions_set_id_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."sets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "keys_set_id_index" ON "keys" USING btree ("set_id");