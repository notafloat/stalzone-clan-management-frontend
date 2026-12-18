CREATE TABLE "auction_activity" (
	"item_id" text PRIMARY KEY NOT NULL,
	"measured_at" timestamp with time zone NOT NULL,
	"sales_per_day" double precision NOT NULL,
	"turnover_per_day" double precision NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auction_items" ALTER COLUMN "viewed_at" DROP NOT NULL;