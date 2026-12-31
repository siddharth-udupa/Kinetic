CREATE TABLE "activity_ratings" (
	"activity_id" uuid PRIMARY KEY NOT NULL,
	"rating" integer NOT NULL,
	CONSTRAINT "rating_range" CHECK ("activity_ratings"."rating" BETWEEN 1 AND 10)
);
--> statement-breakpoint
CREATE TABLE "weekly_goals" (
	"user_id" text NOT NULL,
	"sport" text NOT NULL,
	"effective_week" date NOT NULL,
	"metric" text NOT NULL,
	"target" integer NOT NULL,
	CONSTRAINT "weekly_goals_user_id_sport_effective_week_pk" PRIMARY KEY("user_id","sport","effective_week"),
	CONSTRAINT "weekly_goal_target" CHECK ("weekly_goals"."target" >= 0)
);
--> statement-breakpoint
ALTER TABLE "activity_ratings" ADD CONSTRAINT "activity_ratings_activity_id_activities_activity_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("activity_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_goals" ADD CONSTRAINT "weekly_goals_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;