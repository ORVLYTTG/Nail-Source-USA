import type { BookingOperation, BookingRequest, Capability } from "./types.ts";
import { API_VERSION } from "./types.ts";

const REFERENCE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;
const CORRELATION = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;
const OPERATIONS = new Set<BookingOperation>([
  "getBusiness",
  "listLocations",
  "listServices",
  "getServicePricing",
  "getAvailability",
  "getBooking",
  "createHold",
  "releaseHold",
  "createBooking",
  "rescheduleBooking",
  "cancelBooking",
]);
const MUTATIONS = new Set<BookingOperation>([
  "createHold",
  "releaseHold",
  "createBooking",
  "rescheduleBooking",
  "cancelBooking",
]);

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message = code,
    public readonly retryable = false,
  ) {
    super(message);
  }
}

export const corsHeaders = {
  "access-control-allow-origin": Deno.env.get("BOOKING_ALLOWED_ORIGIN") ?? "*",
  "access-control-allow-headers": "authorization, apikey, content-type, idempotency-key, x-correlation-id",
  "access-control-allow-methods": "POST, OPTIONS",
};

export function correlationId(headers: Headers): string {
  const supplied = headers.get("x-correlation-id")?.trim();
  if (!supplied) return crypto.randomUUID();
  if (!CORRELATION.test(supplied)) throw new ApiError(400, "invalid_request", "Invalid correlation ID");
  return supplied;
}

export function jsonResponse(body: unknown, status = 200, correlation?: string, extraHeaders: HeadersInit = {}) {
  const headers = new Headers({ ...corsHeaders, "content-type": "application/json", ...extraHeaders });
  if (correlation) headers.set("x-correlation-id", correlation);
  return Response.json(body, { status, headers });
}

export function successResponse(data: unknown, status: number, correlation: string) {
  return jsonResponse({ ok: true, data, correlationId: correlation }, status, correlation);
}

export function errorResponse(error: unknown, correlation: string) {
  const normalized = normalizeError(error);
  return jsonResponse(
    {
      ok: false,
      error: { code: normalized.code, message: normalized.message, retryable: normalized.retryable },
      correlationId: correlation,
    },
    normalized.status,
    correlation,
  );
}

export function normalizeError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const message = error instanceof Error ? error.message : "internal_error";
  const code = message.match(
    /(account_scope_forbidden|invalid_capability|service_unavailable|staff_service_ineligible|staff_location_unavailable|outside_booking_window|outside_location_hours|outside_staff_schedule|blackout_conflict|reservation_conflict|hold_not_found|hold_expired_or_invalid|booking_not_found|booking_not_reschedulable|idempotency_key_reused_with_different_request|idempotency_request_in_progress)/,
  )?.[1];
  if (code === "account_scope_forbidden" || code === "invalid_capability") return new ApiError(403, code);
  if (code === "booking_not_found" || code === "hold_not_found") return new ApiError(404, code);
  if (code === "idempotency_request_in_progress") return new ApiError(409, code, code, true);
  if (code === "reservation_conflict" || code === "idempotency_key_reused_with_different_request") {
    return new ApiError(409, code);
  }
  if (code) return new ApiError(422, code);
  console.error(JSON.stringify({ event: "trusted_api_error", message }));
  return new ApiError(500, "internal_error", "The request could not be completed", true);
}

function string(value: unknown, name: string): string {
  if (typeof value !== "string" || !REFERENCE.test(value.trim())) {
    throw new ApiError(400, "invalid_request", `Invalid ${name}`);
  }
  return value.trim();
}

function instant(value: unknown, name: string): string {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    throw new ApiError(400, "invalid_request", `Invalid ${name}`);
  }
  return new Date(value).toISOString();
}

export function capabilityFor(operation: BookingOperation): Capability {
  if (operation === "getBusiness" || operation === "listLocations") return "businesses:read";
  if (operation === "listServices" || operation === "getServicePricing") return "services:read";
  if (operation === "getAvailability") return "availability:read";
  if (operation === "createHold" || operation === "releaseHold") return "holds:write";
  if (operation === "getBooking") return "bookings:read";
  return "bookings:write";
}

export function parseBookingRequest(input: unknown, headers: Headers, correlation: string): BookingRequest {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ApiError(400, "invalid_request", "JSON object required");
  }
  const body = input as Record<string, unknown>;
  if (body.version !== API_VERSION) throw new ApiError(400, "unsupported_version", "version must be v1");
  if (typeof body.operation !== "string" || !OPERATIONS.has(body.operation as BookingOperation)) {
    throw new ApiError(400, "invalid_request", "Invalid operation");
  }
  const operation = body.operation as BookingOperation;
  const request: BookingRequest = {
    version: API_VERSION,
    operation,
    businessRef: string(body.businessRef, "businessRef"),
    correlationId: correlation,
  };
  if (["getAvailability", "createHold", "rescheduleBooking", "getServicePricing"].includes(operation)) {
    request.locationRef = string(body.locationRef, "locationRef");
  }
  if (["createHold", "rescheduleBooking"].includes(operation)) request.staffRef = string(body.staffRef, "staffRef");
  if (["getServicePricing", "getAvailability", "createHold"].includes(operation)) {
    request.serviceRef = string(body.serviceRef, "serviceRef");
  }
  if (["createHold", "rescheduleBooking"].includes(operation)) request.startsAt = instant(body.startsAt, "startsAt");
  if (operation === "getAvailability") {
    request.from = instant(body.from, "from");
    request.to = instant(body.to, "to");
    if (body.staffRef != null) request.staffRef = string(body.staffRef, "staffRef");
  }
  if (["releaseHold", "createBooking"].includes(operation)) request.holdRef = string(body.holdRef, "holdRef");
  if (["getBooking", "rescheduleBooking", "cancelBooking"].includes(operation)) {
    request.bookingRef = string(body.bookingRef, "bookingRef");
  }
  if (operation === "createBooking" && body.customerRef != null) {
    request.customerRef = string(body.customerRef, "customerRef");
  }
  if (operation === "createHold" && body.ttlSeconds != null) {
    if (!Number.isInteger(body.ttlSeconds) || Number(body.ttlSeconds) < 30 || Number(body.ttlSeconds) > 1800) {
      throw new ApiError(400, "invalid_request", "ttlSeconds must be 30..1800");
    }
    request.ttlSeconds = Number(body.ttlSeconds);
  }
  if (MUTATIONS.has(operation)) {
    request.idempotencyKey = string(headers.get("idempotency-key") ?? body.idempotencyKey, "idempotencyKey");
  }
  return request;
}

export function isMutation(operation: BookingOperation): boolean {
  return MUTATIONS.has(operation);
}
