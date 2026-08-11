import postgres from "npm:postgres@3.4.7";
import { createUserAuthenticator } from "./auth.ts";
import { ApiError, correlationId, corsHeaders, errorResponse, successResponse } from "./http.ts";
import type { UserAuthenticator } from "./types.ts";

export interface ReviewInput {
  bookingRef: string;
  experienceRating: number;
  shopRating: number;
  comment: string;
}

export interface ReviewStore {
  submit(userId: string, input: ReviewInput): Promise<unknown>;
  reviewedBookingRefs(userId: string): Promise<string[]>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseBody(input: unknown): { operation: "submit" | "listMine"; review?: ReviewInput } {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new ApiError(400, "invalid_request", "JSON object required");
  const body = input as Record<string, unknown>;
  if (body.version !== "v1") throw new ApiError(400, "unsupported_version", "version must be v1");
  if (body.operation === "listMine") return { operation: "listMine" };
  if (body.operation !== "submit") throw new ApiError(400, "invalid_request", "Invalid operation");
  if (typeof body.bookingRef !== "string" || !UUID.test(body.bookingRef)) throw new ApiError(400, "invalid_request", "Invalid bookingRef");
  const ratings = [body.experienceRating, body.shopRating];
  if (!ratings.every(value => Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 5)) {
    throw new ApiError(400, "invalid_rating", "Ratings must be whole numbers from 1 to 5");
  }
  if (typeof body.comment !== "string" || body.comment.length > 2000) {
    throw new ApiError(400, "invalid_comment", "Comment must be no more than 2000 characters");
  }
  return {
    operation: "submit",
    review: {
      bookingRef: body.bookingRef,
      experienceRating: Number(body.experienceRating),
      shopRating: Number(body.shopRating),
      comment: body.comment.trim(),
    },
  };
}

export function createReviewStore(databaseUrl = Deno.env.get("SUPABASE_DB_URL")): ReviewStore {
  if (!databaseUrl) throw new Error("Missing SUPABASE_DB_URL");
  const sql = postgres(databaseUrl, { prepare: false, max: 2, idle_timeout: 20, connect_timeout: 10 });
  return {
    async submit(userId, input) {
      try {
        const rows = await sql.begin(async tx => {
          const bookings = await tx<{ id: string; business_id: string; location_id: string | null; staff_id: string | null }[]>`select id, business_id, location_id, staff_id
            from booking_api.bookings
            where id = ${input.bookingRef}::uuid and customer_ref = ${userId} and status = 'completed'
            for update`;
          const booking = bookings[0];
          if (!booking) throw new ApiError(403, "review_not_eligible", "Only your completed appointments can be reviewed");
          return await tx`insert into booking_api.customer_reviews
            (booking_id, business_id, location_id, staff_id, customer_id, experience_rating, shop_rating, comment)
            values (${input.bookingRef}::uuid, ${booking.business_id}::uuid, ${booking.location_id ?? null}::uuid,
              ${booking.staff_id ?? null}::uuid, ${userId}::uuid, ${input.experienceRating}, ${input.shopRating}, ${input.comment})
            returning id, booking_id booking_ref, experience_rating, shop_rating, comment, created_at`;
        });
        return rows[0];
      } catch (error) {
        if (error instanceof ApiError) throw error;
        if (typeof error === "object" && error && "code" in error && error.code === "23505") {
          throw new ApiError(409, "review_already_submitted", "This appointment was already reviewed");
        }
        throw error;
      }
    },
    async reviewedBookingRefs(userId) {
      const rows = await sql<{ booking_ref: string }[]>`select booking_id::text booking_ref
        from booking_api.customer_reviews where customer_id = ${userId}::uuid`;
      return rows.map(row => row.booking_ref);
    },
  };
}

export function reviewHandler(store: ReviewStore, auth: UserAuthenticator = createUserAuthenticator()) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    let correlation: string = crypto.randomUUID();
    try {
      correlation = correlationId(request.headers);
      if (request.method !== "POST") throw new ApiError(405, "method_not_allowed", "POST required");
      const user = await auth.authenticate(request);
      const parsed = parseBody(await request.json());
      const data = parsed.operation === "listMine"
        ? { bookingRefs: await store.reviewedBookingRefs(user.id) }
        : await store.submit(user.id, parsed.review!);
      return successResponse(data, parsed.operation === "submit" ? 201 : 200, correlation);
    } catch (error) {
      return errorResponse(error, correlation);
    }
  };
}
