import { createReviewStore, reviewHandler } from "../_shared/reviews.ts";

Deno.serve(reviewHandler(createReviewStore()));
