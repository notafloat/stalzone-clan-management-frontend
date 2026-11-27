CREATE TABLE "kv_stats" (
	"war_date" date NOT NULL,
	"player_uuid" text NOT NULL,
	"stage" integer NOT NULL,
	"kills" integer NOT NULL,
	"deaths" integer NOT NULL,
	"assists" integer NOT NULL,
	"treasury" integer NOT NULL,
	"score" integer NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kv_stats_war_date_player_uuid_stage_pk" PRIMARY KEY("war_date","player_uuid","stage")
);
--> statement-breakpoint
ALTER TABLE "kv_stats" ADD CONSTRAINT "kv_stats_war_date_kv_wars_date_fk" FOREIGN KEY ("war_date") REFERENCES "public"."kv_wars"("date") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kv_stats" ADD CONSTRAINT "kv_stats_player_uuid_players_uuid_fk" FOREIGN KEY ("player_uuid") REFERENCES "public"."players"("uuid") ON DELETE no action ON UPDATE no action;