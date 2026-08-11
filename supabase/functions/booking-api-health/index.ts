import { correlationId, corsHeaders, errorResponse, successResponse } from "../_shared/http.ts";
import { createUserAuthenticator } from "../_shared/auth.ts";

const auth = createUserAuthenticator();

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  let correlation: string = crypto.randomUUID();
  try {
    correlation = correlationId(request.headers);
    await auth.authenticate(request);
    return successResponse({ service: "booking-api-health", version: "1", status: "ok" }, 200, correlation);
  } catch (error) {
    return errorResponse(error, correlation);
  }
});
