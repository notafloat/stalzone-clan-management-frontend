CREATE TABLE "auction_items" (
	"item_id" text PRIMARY KEY NOT NULL,
	"viewed_at" timestamp with time zone NOT NULL,
	"synced_at" timestamp with time zone,
	"newest_at" timestamp with time zone,
	"filled_to" timestamp with time zone,
	"is_complete" boolean DEFAULT false NOT NULL,
	"lots" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"lot_count" integer DEFAULT 0 NOT NULL,
	"lots_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "auction_sales" (
	"item_id" text NOT NULL,
	"sold_at" timestamp with time zone NOT NULL,
	"price" bigint NOT NULL,
	"amount" integer NOT NULL,
	"quality" integer,
	"level" integer,
	CONSTRAINT "auction_sales_item_id_sold_at_price_amount_quality_level_unique" UNIQUE NULLS NOT DISTINCT("item_id","sold_at","price","amount","quality","level")
);
