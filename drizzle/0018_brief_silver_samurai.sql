CREATE TABLE "player_access" (
	"player_uuid" text NOT NULL,
	"permission" text NOT NULL,
	"granted_by" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_access_player_uuid_permission_pk" PRIMARY KEY("player_uuid","permission")
);
--> statement-breakpoint
ALTER TABLE "player_access" ADD CONSTRAINT "player_access_player_uuid_players_uuid_fk" FOREIGN KEY ("player_uuid") REFERENCES "public"."players"("uuid") ON DELETE no action ON UPDATE no action;