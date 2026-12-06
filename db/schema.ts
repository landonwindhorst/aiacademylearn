import { sql } from "drizzle-orm";
import { check, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const reviews = pgTable("reviews", {
  id: serial().primaryKey(),
  rating: integer().notNull(),
  comment: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (review) => [
  check("reviews_valid_rating", sql`${review.rating} between 1 and 5`),
  check("reviews_valid_comment", sql`char_length(${review.comment}) between 1 and 600`),
]);
