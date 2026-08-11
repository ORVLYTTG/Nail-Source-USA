export const API_VERSION = "v1" as const;

export type BookingOperation =
  | "getBusiness"
  | "listLocations"
  | "listServices"
  | "getServicePricing"
  | "getAvailability"
  | "getBooking"
  | "createHold"
  | "releaseHold"
  | "createBooking"
  | "rescheduleBooking"
  | "cancelBooking";

export type Capability =
  | "businesses:read"
  | "services:read"
  | "availability:read"
  | "holds:write"
  | "bookings:read"
  | "bookings:write";

export type HumanRole = "owner" | "admin" | "manager" | "staff";
export type ResourceType = "business" | "location" | "staff" | "service";

export type Principal = {
  accountId: string;
  businessId: string;
  actorId: string;
  actorType: "USER" | "SERVICE";
  capabilities: Capability[];
  role?: HumanRole;
};

export type BookingRequest = {
  version: typeof API_VERSION;
  operation: BookingOperation;
  businessRef: string;
  locationRef?: string;
  staffRef?: string;
  serviceRef?: string;
  startsAt?: string;
  from?: string;
  to?: string;
  holdRef?: string;
  bookingRef?: string;
  customerRef?: string | null;
  ttlSeconds?: number;
  idempotencyKey?: string;
  correlationId: string;
};

export type ResolvedBookingRequest = BookingRequest & {
  businessId: string;
  locationId?: string;
  staffId?: string;
  serviceId?: string;
  holdId?: string;
  bookingId?: string;
};

export type ServiceAssertion = {
  issuer: string;
  audience: string;
  subject: string;
  jti: string;
  issuedAt: number;
  expiresAt: number;
  notBefore?: number;
  capabilities: Capability[];
  businessRefs: string[];
};

export interface BookingDatabase {
  resolveMarketplacePrincipal(
    userId: string,
    businessRef: string,
    operation: BookingOperation,
    capability: Capability,
  ): Promise<Principal | null>;
  resolveServicePrincipal(
    assertion: ServiceAssertion,
    businessRef: string,
    capability: Capability,
  ): Promise<Principal | null>;
  consumeAssertion(assertion: ServiceAssertion): Promise<boolean>;
  resolveRequest(principal: Principal, request: BookingRequest): Promise<ResolvedBookingRequest>;
  execute(principal: Principal, request: ResolvedBookingRequest): Promise<unknown>;
}

export interface UserAuthenticator {
  authenticate(request: Request): Promise<{ id: string }>;
}
