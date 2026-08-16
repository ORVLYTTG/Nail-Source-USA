import postgres from "npm:postgres@3.4.7";
import { ApiError } from "./http.ts";
import type {
  BookingDatabase,
  Capability,
  HumanRole,
  Principal,
  ResolvedBookingRequest,
  ResourceType,
  ServiceAssertion,
} from "./types.ts";

type Sql = ReturnType<typeof postgres>;
type Row = Record<string, unknown>;

export const MARKETPLACE_ROLE_MATRIX: Record<HumanRole, readonly string[]> = {
  owner: [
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
  ],
  admin: [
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
  ],
  manager: [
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
  ],
  staff: [
    "getBusiness",
    "listLocations",
    "listServices",
    "getServicePricing",
    "getAvailability",
    "getBooking",
    "createHold",
    "releaseHold",
    "createBooking",
  ],
};

function firstValue(rows: Row[]): unknown {
  const row = rows[0];
  return row ? Object.values(row)[0] : null;
}

export function createBookingDatabase(databaseUrl = Deno.env.get("SUPABASE_DB_URL")): BookingDatabase {
  if (!databaseUrl) throw new Error("Missing SUPABASE_DB_URL");
  return database(postgres(databaseUrl, { prepare: false, max: 2, idle_timeout: 20, connect_timeout: 10 }));
}

async function publicBusiness(
  sql: Sql,
  businessRef: string,
): Promise<{ businessId: string; accountId: string } | null> {
  const rows = await sql<
    Row[]
  >`select business_id, integration_account_id from booking_api.marketplace_resource_mappings
    where resource_type = 'business' and public_id = ${businessRef} and active and resource_id = business_id limit 1`;
  return rows[0]
    ? { businessId: String(rows[0].business_id), accountId: String(rows[0].integration_account_id) }
    : null;
}

async function mappedResource(
  sql: Sql,
  businessId: string,
  type: ResourceType,
  publicId?: string,
): Promise<string | undefined> {
  if (!publicId) return undefined;
  const rows = await sql<Row[]>`select resource_id from booking_api.marketplace_resource_mappings
    where business_id = ${businessId}::uuid and resource_type = ${type} and public_id = ${publicId} and active limit 1`;
  if (!rows[0]) throw new ApiError(403, "forged_resource_reference", `Unknown ${type} reference`);
  return String(rows[0].resource_id);
}

export function database(sql: Sql): BookingDatabase {
  return {
    async resolveMarketplacePrincipal(userId, businessRef, operation, capability) {
      const mapping = await publicBusiness(sql, businessRef);
      if (!mapping) return null;
      const { businessId, accountId } = mapping;
      const rows = await sql<Row[]>`select a.id account_id, a.capabilities, m.role
        from booking_api.business_memberships m
        join booking_api.integration_accounts a on a.business_id = m.business_id
        join booking_api.businesses b on b.id = m.business_id and b.active and b.booking_enabled
        where m.user_id = ${userId}::uuid and m.business_id = ${businessId}::uuid and m.status = 'active'
          and a.id = ${accountId}::uuid and a.active and ${capability} = any(a.capabilities) limit 1`;
      if (!rows[0]) return null;
      const role = String(rows[0].role) as HumanRole;
      if (!MARKETPLACE_ROLE_MATRIX[role]?.includes(operation)) {
        throw new ApiError(403, "forbidden", "Role cannot perform this operation");
      }
      return {
        accountId: String(rows[0].account_id),
        businessId,
        actorId: userId,
        actorType: "USER",
        role,
        capabilities: rows[0].capabilities as Capability[],
      };
    },
    async resolveServicePrincipal(assertion, businessRef, capability) {
      if (!assertion.capabilities.includes(capability)) {
        throw new ApiError(403, "invalid_capability", "Assertion lacks required capability");
      }
      if (!assertion.businessRefs.includes(businessRef)) {
        throw new ApiError(403, "account_scope_forbidden", "Assertion is not scoped to this business");
      }
      const mapping = await publicBusiness(sql, businessRef);
      if (!mapping) return null;
      const businessId = mapping.businessId;
      const rows = await sql<Row[]>`select a.id account_id, a.capabilities from booking_api.integration_accounts a
        join booking_api.businesses b on b.id=a.business_id and b.active and b.booking_enabled
        where a.client_id = ${assertion.subject} and a.business_id = ${businessId}::uuid and a.active
          and ${capability} = any(capabilities) limit 1`;
      if (!rows[0]) return null;
      return {
        accountId: String(rows[0].account_id),
        businessId,
        actorId: String(rows[0].account_id),
        actorType: "SERVICE",
        capabilities: rows[0].capabilities as Capability[],
      };
    },
    async consumeAssertion(assertion: ServiceAssertion) {
      const rows = await sql<Row[]>`with cleanup as (
          delete from booking_api.service_assertion_replays where expires_at < now() - interval '5 minutes'
        ) insert into booking_api.service_assertion_replays(jti, issuer, subject, expires_at)
        values (${assertion.jti}, ${assertion.issuer}, ${assertion.subject}, to_timestamp(${assertion.expiresAt}))
        on conflict (jti) do nothing returning jti`;
      return Boolean(rows[0]);
    },
    async resolveRequest(principal, request) {
      const resolved: ResolvedBookingRequest = { ...request, businessId: principal.businessId };
      resolved.locationId = await mappedResource(sql, principal.businessId, "location", request.locationRef);
      resolved.staffId = await mappedResource(sql, principal.businessId, "staff", request.staffRef);
      resolved.serviceId = await mappedResource(sql, principal.businessId, "service", request.serviceRef);
      if (resolved.locationId) {
        const rows = await sql<
          Row[]
        >`select 1 from booking_api.locations where id = ${resolved.locationId}::uuid and business_id = ${principal.businessId}::uuid and status = 'active'`;
        if (!rows[0]) throw new ApiError(403, "forged_resource_reference", "Location does not belong to business");
      }
      if (resolved.staffId) {
        const rows = await sql<
          Row[]
        >`select 1 from booking_api.staff_members where id = ${resolved.staffId}::uuid and business_id = ${principal.businessId}::uuid and status = 'active'`;
        if (!rows[0]) throw new ApiError(403, "forged_resource_reference", "Staff does not belong to business");
      }
      if (resolved.serviceId) {
        const rows = await sql<
          Row[]
        >`select 1 from booking_api.services where id = ${resolved.serviceId}::uuid and business_id = ${principal.businessId}::uuid and active`;
        if (!rows[0]) throw new ApiError(403, "forged_resource_reference", "Service does not belong to business");
      }
      if (request.holdRef) {
        const rows = await sql<Row[]>`select id from booking_api.reservations where id = ${request.holdRef}::uuid
          and business_id = ${principal.businessId}::uuid and account_id = ${principal.accountId}::uuid and kind = 'HOLD' limit 1`;
        if (!rows[0]) throw new ApiError(404, "hold_not_found");
        resolved.holdId = String(rows[0].id);
      }
      if (request.bookingRef) {
        const rows = await sql<Row[]>`select id from booking_api.bookings where id = ${request.bookingRef}::uuid
          and business_id = ${principal.businessId}::uuid and account_id = ${principal.accountId}::uuid limit 1`;
        if (!rows[0]) throw new ApiError(404, "booking_not_found");
        resolved.bookingId = String(rows[0].id);
      }
      return resolved;
    },
    execute: (principal, request) => execute(sql, principal, request),
  };
}

async function execute(sql: Sql, p: Principal, r: ResolvedBookingRequest): Promise<unknown> {
  switch (r.operation) {
    case "getBusiness":
      return (await sql`select id booking_ref, name, slug public_ref, timezone from booking_api.businesses where id=${p.businessId}::uuid and active`)[
        0
      ] ?? null;
    case "listLocations":
      return await sql`select m.public_id location_ref, l.name, l.timezone, l.city, l.region, l.country_code from booking_api.locations l join booking_api.marketplace_resource_mappings m on m.business_id=l.business_id and m.resource_type='location' and m.resource_id=l.id and m.active where l.business_id=${p.businessId}::uuid and l.status='active' order by l.name`;
    case "listServices":
      return await sql`select m.public_id service_ref, s.name, s.description, s.duration_minutes, s.price_cents, 'USD' currency from booking_api.services s join booking_api.marketplace_resource_mappings m on m.business_id=s.business_id and m.resource_type='service' and m.resource_id=s.id and m.active where s.business_id=${p.businessId}::uuid and s.active order by s.name`;
    case "getServicePricing":
      return (await sql`select price_cents, currency from booking_api.service_price(${p.businessId}::uuid, ${r
        .locationId!}::uuid, ${r.staffId ?? null}::uuid, ${r.serviceId!}::uuid, now())`)[0] ?? null;
    case "getAvailability":
      return await sql`select * from booking_api.get_availability(${p.accountId}::uuid, ${p.businessId}::uuid, ${r
        .locationId!}::uuid, ${r.serviceId!}::uuid, ${r.from!}::timestamptz, ${r.to!}::timestamptz, ${
        r.staffId ?? null
      }::uuid)`;
    case "getBooking":
      return (await sql`select id booking_ref, status, starts_at, ends_at, price_cents, currency, correlation_id from booking_api.bookings where id=${r
        .bookingId!}::uuid and business_id=${p.businessId}::uuid and account_id=${p.accountId}::uuid`)[0] ?? null;
    case "createHold":
      return firstValue(
        await sql`select booking_api.create_hold(${p.accountId}::uuid, ${p.businessId}::uuid, ${r
          .locationId!}::uuid, ${r.staffId!}::uuid, ${r.serviceId!}::uuid, ${r.startsAt!}::timestamptz, ${r
          .idempotencyKey!}, ${r.correlationId}, ${r.ttlSeconds ?? 300})` as Row[],
      );
    case "releaseHold":
      return firstValue(
        await sql`select booking_api.release_hold(${p.accountId}::uuid, ${p.businessId}::uuid, ${r.holdId!}::uuid, ${r
          .idempotencyKey!}, ${r.correlationId})` as Row[],
      );
    case "createBooking":
      return firstValue(
        await sql`select booking_api.create_booking(${p.accountId}::uuid, ${p.businessId}::uuid, ${r.holdId!}::uuid, ${
          r.customerRef ?? null
        }, ${r.idempotencyKey!}, ${r.correlationId})` as Row[],
      );
    case "rescheduleBooking":
      return firstValue(
        await sql`select booking_api.reschedule_booking(${p.accountId}::uuid, ${p.businessId}::uuid, ${r
          .bookingId!}::uuid, ${r.locationId!}::uuid, ${r.staffId!}::uuid, ${r.startsAt!}::timestamptz, ${r
          .idempotencyKey!}, ${r.correlationId})` as Row[],
      );
    case "cancelBooking":
      return firstValue(
        await sql`select booking_api.cancel_booking(${p.accountId}::uuid, ${p.businessId}::uuid, ${r
          .bookingId!}::uuid, ${r.idempotencyKey!}, ${r.correlationId})` as Row[],
      );
  }
}
