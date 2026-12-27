CREATE TABLE "map3d_guests" (
	"id" text PRIMARY KEY NOT NULL,
	"link_id" text NOT NULL,
	"secret_hash" text NOT NULL,
	"name" text NOT NULL,
	"decision" text DEFAULT 'waiting' NOT NULL,
	"expires_at" timestamp with time zone,
	"decided_by" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "map3d_links" (
	"id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"name" text NOT NULL,
	"closed_at" timestamp with time zone,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "map3d_links_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "map3d_guests" ADD CONSTRAINT "map3d_guests_link_id_map3d_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."map3d_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "map3d_guests_link_id_idx" ON "map3d_guests" USING btree ("link_id");