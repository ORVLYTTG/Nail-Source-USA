import { reviewHandler, type ReviewStore } from "../_shared/reviews.ts";
import { ApiError } from "../_shared/http.ts";
import { assertEquals } from "./test_helpers.ts";

const userId = "11111111-1111-4111-8111-111111111111";
const bookingRef = "22222222-2222-4222-8222-222222222222";
const auth = { authenticate: () => Promise.resolve({ id: userId }) };

function store(overrides: Partial<ReviewStore> = {}): ReviewStore {
  return {
    submit: () => Promise.resolve({ id: "review-1" }),
    reviewedBookingRefs: () => Promise.resolve([]),
    ...overrides,
  };
}

function request(body: unknown) {
  return new Request("http://local", { method: "POST", body: JSON.stringify(body) });
}

Deno.test("review submission validates both ratings", async () => {
  const response = await reviewHandler(store(), auth)(request({
    version: "v1", operation: "submit", bookingRef, experienceRating: 5, shopRating: 0, comment: "Great",
  }));
  assertEquals(response.status, 400);
  assertEquals((await response.json()).error.code, "invalid_rating");
});

Deno.test("review submission binds the authenticated user to the store call", async () => {
  let submittedUser = "";
  const response = await reviewHandler(store({ submit: (id) => {
    submittedUser = id;
    return Promise.resolve({ id: "review-1" });
  } }), auth)(request({
    version: "v1", operation: "submit", bookingRef, experienceRating: 5, shopRating: 4, comment: "Great",
  }));
  assertEquals(response.status, 201);
  assertEquals(submittedUser, userId);
});

Deno.test("review list returns only the caller's reviewed booking references", async () => {
  const response = await reviewHandler(store({ reviewedBookingRefs: () => Promise.resolve([bookingRef]) }), auth)(
    request({ version: "v1", operation: "listMine" }),
  );
  assertEquals(response.status, 200);
  assertEquals((await response.json()).data.bookingRefs, [bookingRef]);
});

Deno.test("non-owner, incomplete, and cancelled bookings use the same eligibility denial", async () => {
  const response = await reviewHandler(store({
    submit: () => Promise.reject(new ApiError(403, "review_not_eligible", "Only your completed appointments can be reviewed")),
  }), auth)(request({
    version: "v1", operation: "submit", bookingRef, experienceRating: 5, shopRating: 5, comment: "Great",
  }));
  const body = await response.json();
  assertEquals(response.status, 403);
  assertEquals(body.error.code, "review_not_eligible");
});

Deno.test("duplicate review submission has a stable conflict response", async () => {
  const response = await reviewHandler(store({
    submit: () => Promise.reject(new ApiError(409, "review_already_submitted", "This appointment was already reviewed")),
  }), auth)(request({
    version: "v1", operation: "submit", bookingRef, experienceRating: 4, shopRating: 5, comment: "Great",
  }));
  const body = await response.json();
  assertEquals(response.status, 409);
  assertEquals(body.error.code, "review_already_submitted");
});

Deno.test("customer update and delete operations are not part of the API", async () => {
  for (const operation of ["update", "delete"]) {
    const response = await reviewHandler(store(), auth)(request({ version: "v1", operation, bookingRef }));
    assertEquals(response.status, 400);
    assertEquals((await response.json()).error.code, "invalid_request");
  }
});
