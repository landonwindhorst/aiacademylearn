import type { Config } from "@netlify/server";
import { desc, lt } from "drizzle-orm";
import { getDb } from "../../db/index.ts";
import { reviews } from "../../db/schema.ts";

const listPath = "/api/reviews";
const submitPath = "/api/reviews/submit";
const pageSize = 6;
const maxBodySize = 4096;

export const config: Config = { path: ["/api/reviews", "/api/reviews/submit"] };

function json(data: object, status = 200, extraHeaders?: Record<string, string>) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...extraHeaders },
  });
}

async function listReviews(url: URL) {
  const before = url.searchParams.get("before");
  const cursor = Number(before);
  if (before !== null && (!/^[1-9]\d*$/.test(before) || cursor > 2147483647)) {
    return json({ error: "That review page is invalid." }, 400);
  }

  const rows = await getDb().select().from(reviews)
    .where(before === null ? undefined : lt(reviews.id, cursor))
    .orderBy(desc(reviews.id))
    .limit(pageSize + 1);

  return json({
    reviews: rows.slice(0, pageSize),
    nextCursor: rows.length > pageSize ? rows[pageSize - 1].id : null,
  });
}

async function submitReview(request: Request) {
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "Reviews must be submitted as JSON." }, 415);
  }
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return json({ error: "Post your review from the AI Academy website." }, 403);
  }

  const reader = request.body?.getReader();
  if (!reader) return json({ error: "Enter a rating and a review." }, 400);

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  let input: unknown;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBodySize) {
        await reader.cancel();
        return json({ error: "That review is too long." }, 413);
      }
      body += decoder.decode(value, { stream: true });
    }
    input = JSON.parse(body + decoder.decode());
  } catch {
    return json({ error: "That review could not be read." }, 400);
  }

  if (!input || typeof input !== "object" || !("rating" in input) || !("comment" in input)) {
    return json({ error: "Enter a rating and a review." }, 400);
  }

  const { rating } = input;
  const comment = typeof input.comment === "string" ? input.comment.trim() : "";
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return json({ error: "Choose a rating from 1 to 5 stars." }, 400);
  }
  if (!comment || comment.length > 600 || /[\u0000\uD800-\uDFFF]/u.test(comment)) {
    return json({ error: "Write a review between 1 and 600 characters." }, 400);
  }

  const [review] = await getDb().insert(reviews).values({ rating, comment }).returning();
  return json({ review }, 201);
}

export default async (request: Request) => {
  const url = new URL(request.url);
  try {
    if (url.pathname === listPath) {
      if (request.method === "GET") return await listReviews(url);
      return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
    }
    if (url.pathname === submitPath) {
      if (request.method === "POST") return await submitReview(request);
      return json({ error: "Method not allowed." }, 405, { Allow: "POST" });
    }
    return json({ error: "Not found." }, 404);
  } catch {
    console.error("Reviews database request failed.");
    return json({ error: "Reviews are temporarily unavailable. Please try again." }, 503);
  }
};
