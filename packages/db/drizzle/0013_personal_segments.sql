CREATE TABLE "activity_tracks" (
	"activity_id" uuid PRIMARY KEY NOT NULL,
	"south" integer NOT NULL,
	"north" integer NOT NULL,
	"west" integer NOT NULL,
	"east" integer NOT NULL,
	"sections" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "personal_segments" (
	"segment_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"name" text NOT NULL,
	"start_distance" integer NOT NULL,
	"distance" integer NOT NULL,
	"path" jsonb NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "segment_range" CHECK ("personal_segments"."start_distance" >= 0 AND "personal_segments"."distance" BETWEEN 200 AND 10000)
);
--> statement-breakpoint
CREATE TABLE "segment_attempts" (
	"segment_id" uuid NOT NULL,
	"activity_id" uuid NOT NULL,
	"start_distance" integer NOT NULL,
	"end_distance" integer NOT NULL,
	"duration" integer NOT NULL,
	CONSTRAINT "segment_attempts_segment_id_activity_id_pk" PRIMARY KEY("segment_id","activity_id"),
	CONSTRAINT "attempt_range" CHECK ("segment_attempts"."start_distance" >= 0 AND "segment_attempts"."end_distance" > "segment_attempts"."start_distance" AND "segment_attempts"."duration" > 0)
);
--> statement-breakpoint
ALTER TABLE "activity_tracks" ADD CONSTRAINT "activity_tracks_activity_id_activities_activity_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("activity_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_segments" ADD CONSTRAINT "personal_segments_source_id_activity_tracks_activity_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."activity_tracks"("activity_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segment_attempts" ADD CONSTRAINT "segment_attempts_segment_id_personal_segments_segment_id_fk" FOREIGN KEY ("segment_id") REFERENCES "public"."personal_segments"("segment_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segment_attempts" ADD CONSTRAINT "segment_attempts_activity_id_activity_tracks_activity_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activity_tracks"("activity_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "personal_segments_range_idx" ON "personal_segments" USING btree ("source_id","start_distance","distance");--> statement-breakpoint
CREATE INDEX "segment_attempts_activity_idx" ON "segment_attempts" USING btree ("activity_id");