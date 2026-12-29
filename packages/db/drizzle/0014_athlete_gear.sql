CREATE TABLE "activity_gear" (
	"activity_id" uuid PRIMARY KEY NOT NULL,
	"gear_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_gear" (
	"gear_id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"retired" boolean DEFAULT false NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gear_kind" CHECK ("athlete_gear"."kind" IN ('shoes', 'bike', 'other'))
);
--> statement-breakpoint
ALTER TABLE "activity_gear" ADD CONSTRAINT "activity_gear_activity_id_activities_activity_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("activity_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_gear" ADD CONSTRAINT "activity_gear_gear_id_athlete_gear_gear_id_fk" FOREIGN KEY ("gear_id") REFERENCES "public"."athlete_gear"("gear_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_gear" ADD CONSTRAINT "athlete_gear_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_gear_gear_idx" ON "activity_gear" USING btree ("gear_id");--> statement-breakpoint
CREATE INDEX "athlete_gear_library_idx" ON "athlete_gear" USING btree ("user_id","retired","created","gear_id");