CREATE TABLE "athlete_follows" (
	"follower_id" text NOT NULL,
	"target_id" text NOT NULL,
	CONSTRAINT "athlete_follows_follower_id_target_id_pk" PRIMARY KEY("follower_id","target_id"),
	CONSTRAINT "different_athletes" CHECK ("athlete_follows"."follower_id" <> "athlete_follows"."target_id")
);
--> statement-breakpoint
ALTER TABLE "athlete_profiles" ADD COLUMN "share_id" uuid;--> statement-breakpoint
ALTER TABLE "athlete_follows" ADD CONSTRAINT "athlete_follows_follower_id_athlete_profiles_user_id_fk" FOREIGN KEY ("follower_id") REFERENCES "public"."athlete_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_follows" ADD CONSTRAINT "athlete_follows_target_id_athlete_profiles_user_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."athlete_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "athlete_follows_target_idx" ON "athlete_follows" USING btree ("target_id","follower_id");--> statement-breakpoint
ALTER TABLE "athlete_profiles" ADD CONSTRAINT "athlete_profiles_share_id_unique" UNIQUE("share_id");