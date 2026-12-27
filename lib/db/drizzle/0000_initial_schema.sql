CREATE TYPE "public"."uc_order_status" AS ENUM('pending', 'paid', 'cancelled');--> statement-breakpoint
CREATE TABLE "uc_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"telegram_id" text NOT NULL,
	"display_name" text NOT NULL,
	"username" text,
	"player_id" text NOT NULL,
	"product_id" text NOT NULL,
	"uc_amount" integer NOT NULL,
	"price_rub" integer NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "uc_order_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "uc_player_profiles" (
	"telegram_id" text PRIMARY KEY NOT NULL,
	"saved_player_id" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "uc_products" (
	"id" text PRIMARY KEY NOT NULL,
	"uc_amount" integer NOT NULL,
	"price_rub" integer,
	"description" text DEFAULT '' NOT NULL,
	"image_url" text,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
