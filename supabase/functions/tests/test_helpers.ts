import type {
  BookingDatabase,
  BookingRequest,
  Capability,
  Principal,
  ResolvedBookingRequest,
  ServiceAssertion,
} from "../_shared/types.ts";

export function assertEquals(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

export const ids = {
  business: "10000000-0000-4000-8000-000000000001",
  account: "20000000-0000-4000-8000-000000000001",
  user: "30000000-0000-4000-8000-000000000001",
  location: "40000000-0000-4000-8000-000000000001",
  staff: "50000000-0000-4000-8000-000000000001",
  service: "60000000-0000-4000-8000-000000000001",
};

export const principal: Principal = {
  accountId: ids.account,
  businessId: ids.business,
  actorId: ids.user,
  actorType: "USER",
  role: "manager",
  capabilities: [
    "businesses:read",
    "services:read",
    "availability:read",
    "holds:write",
    "bookings:read",
    "bookings:write",
  ],
};

export function fakeDatabase(overrides: Partial<BookingDatabase> = {}): BookingDatabase {
  return {
    resolveMarketplacePrincipal: () => Promise.resolve(principal),
    resolveServicePrincipal: () => Promise.resolve({ ...principal, actorType: "SERVICE" }),
    consumeAssertion: () => Promise.resolve(true),
    resolveRequest: (_principal: Principal, request: BookingRequest) =>
      Promise.resolve({ ...request, businessId: ids.business } as ResolvedBookingRequest),
    execute: (_principal: Principal, request: ResolvedBookingRequest) =>
      Promise.resolve({ operation: request.operation }),
    ...overrides,
  };
}

export function assertion(overrides: Partial<ServiceAssertion> = {}): ServiceAssertion {
  const now = Math.floor(Date.now() / 1000);
  return {
    issuer: "https://mark-lee.test",
    audience: "nail-source-api",
    subject: "mark-lee",
    jti: crypto.randomUUID(),
    issuedAt: now,
    expiresAt: now + 120,
    capabilities: ["availability:read"] as Capability[],
    businessRefs: ["nail-source"],
    ...overrides,
  };
}

export function requestBody(operation = "getAvailability") {
  return {
    version: "v1",
    operation,
    businessRef: "nail-source",
    locationRef: "s1",
    staffRef: "p1",
    serviceRef: "srv1",
    from: "2030-01-01T09:00:00Z",
    to: "2030-01-01T17:00:00Z",
  };
}
