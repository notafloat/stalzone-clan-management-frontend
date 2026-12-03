CREATE TABLE "gear_items" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"rank" text NOT NULL,
	"aliases" jsonb NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "player_gear" (
	"player_uuid" text NOT NULL,
	"item_id" text NOT NULL,
	"level" integer NOT NULL,
	"artefacts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source" text NOT NULL,
	"confirmed_at" timestamp with time zone NOT NULL,
	"confirmed_by" text,
	CONSTRAINT "player_gear_player_uuid_item_id_pk" PRIMARY KEY("player_uuid","item_id")
);
--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "gear_check_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "gear_seen_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "player_gear" ADD CONSTRAINT "player_gear_player_uuid_players_uuid_fk" FOREIGN KEY ("player_uuid") REFERENCES "public"."players"("uuid") ON DELETE no action ON UPDATE no action;