CREATE TABLE "activity_efforts" (
	"activity_id" uuid NOT NULL,
	"distance" integer NOT NULL,
	"start_distance" integer NOT NULL,
	"duration" integer NOT NULL,
	CONSTRAINT "activity_efforts_activity_id_distance_pk" PRIMARY KEY("activity_id","distance")
);
--> statement-breakpoint
ALTER TABLE "activity_efforts" ADD CONSTRAINT "activity_efforts_activity_id_activities_activity_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("activity_id") ON DELETE cascade ON UPDATE no action;