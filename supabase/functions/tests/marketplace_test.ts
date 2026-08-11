import { ApiError } from "../_shared/http.ts";
import { createUserAuthenticator } from "../_shared/auth.ts";
import { marketplaceHandler } from "../_shared/handler.ts";
import { MARKETPLACE_ROLE_MATRIX } from "../_shared/database.ts";
import { assertEquals, fakeDatabase, ids, requestBody } from "./test_helpers.ts";

Deno.env.set("SUPABASE_URL", "https://test.supabase.co");
Deno.env.set("SUPABASE_ANON_KEY", "publishable-test-key");

Deno.test("marketplace missing JWT is unauthenticated", async () => {
  const response = await marketplaceHandler(fakeDatabase(), createUserAuthenticator())(
    new Request("http://local", { method: "POST", body: JSON.stringify(requestBody()) }),
  );
  assertEquals(response.status, 401);
});

Deno.test("marketplace invalid JWT is unauthenticated", async () => {
  const auth = createUserAuthenticator(() => Promise.resolve(new Response("{}", { status: 401 })));
  const response = await marketplaceHandler(fakeDatabase(), auth)(
    new Request("http://local", {
      method: "POST",
      headers: { authorization: "Bearer invalid" },
      body: JSON.stringify(requestBody()),
    }),
  );
  assertEquals(response.status, 401);
});

Deno.test("valid user without membership is forbidden", async () => {
  const db = fakeDatabase({ resolveMarketplacePrincipal: () => Promise.resolve(null) });
  const response = await marketplaceHandler(db, { authenticate: () => Promise.resolve({ id: ids.user }) })(
    new Request("http://local", { method: "POST", body: JSON.stringify(requestBody()) }),
  );
  assertEquals(response.status, 403);
});

Deno.test("allowed member gets data and generated correlation ID", async () => {
  const response = await marketplaceHandler(fakeDatabase(), { authenticate: () => Promise.resolve({ id: ids.user }) })(
    new Request("http://local", { method: "POST", body: JSON.stringify(requestBody()) }),
  );
  const body = await response.json();
  assertEquals(response.status, 200);
  assertEquals(body.ok, true);
  assertEquals(typeof body.correlationId, "string");
  assertEquals(response.headers.get("x-correlation-id"), body.correlationId);
});

Deno.test("staff role is explicitly forbidden from cancel administration", () => {
  assertEquals(MARKETPLACE_ROLE_MATRIX.staff.includes("cancelBooking"), false);
  assertEquals(MARKETPLACE_ROLE_MATRIX.manager.includes("cancelBooking"), true);
});

Deno.test("forged resource IDs are rejected before core execution", async () => {
  let executed = false;
  const db = fakeDatabase({
    resolveRequest: () => Promise.reject(new ApiError(403, "forged_resource_reference")),
    execute: () => {
      executed = true;
      return Promise.resolve({});
    },
  });
  const response = await marketplaceHandler(db, { authenticate: () => Promise.resolve({ id: ids.user }) })(
    new Request("http://local", { method: "POST", body: JSON.stringify(requestBody()) }),
  );
  assertEquals(response.status, 403);
  assertEquals(executed, false);
});

Deno.test("mutations require an idempotency key", async () => {
  const response = await marketplaceHandler(fakeDatabase(), { authenticate: () => Promise.resolve({ id: ids.user }) })(
    new Request("http://local", {
      method: "POST",
      body: JSON.stringify({ ...requestBody("createHold"), startsAt: "2030-01-01T09:00:00Z" }),
    }),
  );
  assertEquals(response.status, 400);
});

Deno.test("database idempotency and booking conflicts have stable HTTP mappings", async () => {
  for (
    const [code, retryable] of [["reservation_conflict", false], [
      "idempotency_key_reused_with_different_request",
      false,
    ], ["idempotency_request_in_progress", true]] as const
  ) {
    const db = fakeDatabase({ execute: () => Promise.reject(new Error(code)) });
    const response = await marketplaceHandler(db, { authenticate: () => Promise.resolve({ id: ids.user }) })(
      new Request("http://local", {
        method: "POST",
        headers: { "idempotency-key": "idem-12345678" },
        body: JSON.stringify({ ...requestBody("createHold"), startsAt: "2030-01-01T09:00:00Z" }),
      }),
    );
    const body = await response.json();
    assertEquals(response.status, 409);
    assertEquals(body.error.code, code);
    assertEquals(body.error.retryable, retryable);
  }
});
