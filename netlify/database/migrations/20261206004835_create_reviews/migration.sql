CREATE TABLE "reviews" (
	"id" serial PRIMARY KEY,
	"rating" integer NOT NULL,
	"comment" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reviews_valid_rating" CHECK ("rating" between 1 and 5),
	CONSTRAINT "reviews_valid_comment" CHECK (char_length("comment") between 1 and 600)
);
