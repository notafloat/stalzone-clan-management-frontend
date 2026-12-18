CREATE TABLE "auction_views" (
	"character_id" text NOT NULL,
	"item_id" text NOT NULL,
	"viewed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "auction_views_character_id_item_id_pk" PRIMARY KEY("character_id","item_id")
);
