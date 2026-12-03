CREATE TABLE "player_tags" (
	"player_uuid" text PRIMARY KEY NOT NULL,
	"tags" jsonb NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "player_tags" ADD CONSTRAINT "player_tags_player_uuid_players_uuid_fk" FOREIGN KEY ("player_uuid") REFERENCES "public"."players"("uuid") ON DELETE no action ON UPDATE no action;