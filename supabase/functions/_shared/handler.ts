import {
  ApiError,
  capabilityFor,
  correlationId,
  corsHeaders,
  errorResponse,
  jsonResponse,
  parseBookingRequest,
  successResponse,
} from "./http.ts";
import type { BookingDatabase, BookingOperation, ServiceAssertion, UserAuthenticator } from "./types.ts";
import { verifyServiceAssertion } from "./auth.ts";

function operationResponse(operation: BookingOperation, data: unknown, correlation: string): Response {
  if (data && typeof data === "object" && "ok" in data && (data as { ok: unknown }).ok === false) {
    const code = String((data as { error?: unknown }).error ?? "reservation_conflict");
    return errorResponse(new Error(code), correlation);
  }
  return successResponse(data, operation === "createHold" || operation === "createBooking" ? 201 : 200, correlation);
}

export function marketplaceHandler(db: BookingDatabase, auth: UserAuthenticator) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    let correlation: string = crypto.randomUUID();
    try {
      correlation = correlationId(request.headers);
      if (request.method !== "POST") {
        return jsonResponse(
          {
            ok: false,
            error: { code: "method_not_allowed", message: "POST required", retryable: false },
            correlationId: correlation,
          },
          405,
          correlation,
          { allow: "POST, OPTIONS" },
        );
      }
      const user = await auth.authenticate(request);
      const parsed = parseBookingRequest(await request.json(), request.headers, correlation);
      const capability = capabilityFor(parsed.operation);
      const principal = await db.resolveMarketplacePrincipal(user.id, parsed.businessRef, parsed.operation, capability);
      if (!principal) throw new ApiError(403, "forbidden", "No active membership or capability");
      if (parsed.operation === "createBooking") parsed.customerRef = user.id;
      const resolved = await db.resolveRequest(principal, parsed);
      return operationResponse(parsed.operation, await db.execute(principal, resolved), correlation);
    } catch (error) {
      if (error instanceof SyntaxError) {
        return errorResponse(new ApiError(400, "invalid_request", "Invalid JSON"), correlation);
      }
      return errorResponse(error, correlation);
    }
  };
}

export function serviceHandler(
  db: BookingDatabase,
  authenticate: (request: Request) => Promise<ServiceAssertion> = verifyServiceAssertion,
) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    let correlation: string = crypto.randomUUID();
    try {
      correlation = correlationId(request.headers);
      if (request.method !== "POST") {
        return jsonResponse(
          {
            ok: false,
            error: { code: "method_not_allowed", message: "POST required", retryable: false },
            correlationId: correlation,
          },
          405,
          correlation,
          { allow: "POST, OPTIONS" },
        );
      }
      const assertion = await authenticate(request);
      const parsed = parseBookingRequest(await request.json(), request.headers, correlation);
      const capability = capabilityFor(parsed.operation);
      if (!assertion.capabilities.includes(capability)) {
        throw new ApiError(403, "invalid_capability", "Assertion lacks required capability");
      }
      if (!assertion.businessRefs.includes(parsed.businessRef)) {
        throw new ApiError(403, "account_scope_forbidden", "Assertion is not scoped to this business");
      }
      if (!await db.consumeAssertion(assertion)) {
        throw new ApiError(409, "assertion_replayed", "Service assertion has already been used");
      }
      const principal = await db.resolveServicePrincipal(assertion, parsed.businessRef, capability);
      if (!principal) throw new ApiError(403, "account_scope_forbidden", "No matching integration principal");
      const resolved = await db.resolveRequest(principal, parsed);
      return operationResponse(parsed.operation, await db.execute(principal, resolved), correlation);
    } catch (error) {
      if (error instanceof SyntaxError) {
        return errorResponse(new ApiError(400, "invalid_request", "Invalid JSON"), correlation);
      }
      return errorResponse(error, correlation);
    }
  };
}
