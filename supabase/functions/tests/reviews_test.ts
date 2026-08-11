import { reviewHandler, type ReviewStore } from "../_shared/reviews.ts";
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
