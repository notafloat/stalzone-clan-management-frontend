CREATE TABLE "auction_favorites" (
	"character_id" text NOT NULL,
	"item_id" text NOT NULL,
	"added_at" timestamp with time zone NOT NULL,
	CONSTRAINT "auction_favorites_character_id_item_id_pk" PRIMARY KEY("character_id","item_id")
);
