import postgres from "npm:postgres@3.4.7";
import { ApiError, correlationId, corsHeaders, errorResponse, jsonResponse, successResponse } from "./http.ts";
import type { UserAuthenticator } from "./types.ts";

type Sql = ReturnType<typeof postgres>;
type Row = Record<string, unknown>;
type OnboardingOperation = "get" | "save" | "activate";

function requiredText(value: unknown, name: string, max = 200): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new ApiError(400, "invalid_request", `Invalid ${name}`);
  }
  return value.trim();
}

function optionalText(value: unknown, name: string, max = 500): string {
  if (value == null || value === "") return "";
  return requiredText(value, name, max);
}

function uuid(value: unknown, name: string): string {
  const parsed = requiredText(value, name, 36);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parsed)) {
    throw new ApiError(400, "invalid_request", `Invalid ${name}`);
  }
  return parsed;
}

function asObject(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ApiError(400, "invalid_request", `${name} is required`);
  return value as Record<string, unknown>;
}

function asArray(value: unknown, name: string, max = 100): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length > max || value.some(item => !item || typeof item !== "object" || Array.isArray(item))) {
    throw new ApiError(400, "invalid_request", `Invalid ${name}`);
  }
  return value as Record<string, unknown>[];
}

async function managedBusiness(sql: Sql, userId: string, requested?: string): Promise<string | null> {
  const rows = requested
    ? await sql<Row[]>`select business_id from booking_api.business_memberships where user_id=${userId}::uuid and business_id=${requested}::uuid and status='active' and role=any(array['owner','admin','manager']) limit 1`
    : await sql<Row[]>`select business_id from booking_api.business_memberships where user_id=${userId}::uuid and status='active' and role=any(array['owner','admin','manager']) order by created_at limit 1`;
  return rows[0] ? String(rows[0].business_id) : null;
}

async function snapshot(sql: Sql, userId: string, businessId: string) {
  const allowed = await managedBusiness(sql, userId, businessId);
  if (!allowed) throw new ApiError(403, "onboarding_forbidden", "You cannot manage this business.");
  const [businessRows, locationRows, services, staffRows, eligibility, hours] = await Promise.all([
    sql<Row[]>`select id, name, timezone, coalesce(website_url,'') website_url, coalesce(logo_url,'') logo_url, booking_enabled from booking_api.businesses where id=${businessId}::uuid`,
    sql<Row[]>`select id, coalesce(address_line1,'') address_line1, coalesce(city,'') city, coalesce(region,'') region, coalesce(postal_code,'') postal_code, coalesce(phone,'') phone from booking_api.locations where business_id=${businessId}::uuid order by created_at limit 1`,
    sql<Row[]>`select s.id,s.name,s.duration_minutes,s.active,coalesce((select p.price_cents from booking_api.service_prices p where p.service_id=s.id and p.effective_range @> now() order by lower(p.effective_range) desc limit 1),s.price_cents) price_cents from booking_api.services s where s.business_id=${businessId}::uuid order by s.created_at`,
    sql<Row[]>`select id,display_name,(status='active') bookable from booking_api.staff_members where business_id=${businessId}::uuid order by created_at`,
    sql<Row[]>`select staff_id,service_id from booking_api.staff_services where business_id=${businessId}::uuid and active`,
    sql<Row[]>`select weekday,is_closed,coalesce(opens_at::text,'10:00:00') opens_at,coalesce(closes_at::text,'19:00:00') closes_at from booking_api.location_hours where business_id=${businessId}::uuid order by weekday`,
  ]);
  const business = businessRows[0];
  const location = locationRows[0] ?? {};
  if (!business) throw new ApiError(404, "business_not_found", "Business not found.");
  const eligibilityByStaff = new Map<string, string[]>();
  for (const row of eligibility) eligibilityByStaff.set(String(row.staff_id), [...(eligibilityByStaff.get(String(row.staff_id)) ?? []), String(row.service_id)]);
  const byDay = new Map(hours.map(row => [Number(row.weekday), row]));
  const draft = {
    businessId,
    locationId: location.id ? String(location.id) : undefined,
    business: {
      name: String(business.name), addressLine1: String(location.address_line1 ?? ""), city: String(location.city ?? ""),
      region: String(location.region ?? ""), postalCode: String(location.postal_code ?? ""), phone: String(location.phone ?? ""),
      website: String(business.website_url), logoUrl: String(business.logo_url), timezone: String(business.timezone),
    },
    services: services.map(row => ({ id: String(row.id), name: String(row.name), priceCents: Number(row.price_cents), durationMinutes: Number(row.duration_minutes), active: Boolean(row.active) })),
    staff: staffRows.map(row => ({ id: String(row.id), displayName: String(row.display_name), bookable: Boolean(row.bookable), serviceIds: eligibilityByStaff.get(String(row.id)) ?? [] })),
    hours: Array.from({ length: 7 }, (_, weekday) => { const row = byDay.get(weekday); return { weekday, isClosed: row ? Boolean(row.is_closed) : true, opensAt: String(row?.opens_at ?? "10:00").slice(0, 5), closesAt: String(row?.closes_at ?? "19:00").slice(0, 5) }; }),
    bookingEnabled: Boolean(business.booking_enabled),
  };
  const readinessRows = await sql<Row[]>`select booking_api.onboarding_readiness(${businessId}::uuid) readiness`;
  return { draft, readiness: readinessRows[0].readiness };
}

async function createDraft(sql: Sql, userId: string, draft: Record<string, unknown>): Promise<string> {
  const business = asObject(draft.business, "business");
  const name = optionalText(business.name, "business name", 160) || "My nail business";
  const businessId = crypto.randomUUID();
  const slug = `business-${businessId.slice(0, 8)}`;
  await sql.begin(async tx => {
    await tx`insert into booking_api.businesses(id,slug,name,timezone,active,booking_enabled) values(${businessId}::uuid,${slug},${name},${optionalText(business.timezone,"timezone",80) || "America/New_York"},true,false)`;
    await tx`insert into booking_api.business_memberships(business_id,user_id,role,status) values(${businessId}::uuid,${userId}::uuid,'owner','active')`;
    const accounts = await tx<Row[]>`insert into booking_api.integration_accounts(name,client_id,client_secret_hash,business_id,capabilities,active) values(${`${name} marketplace`},${`onboarding:${businessId}`},encode(digest(gen_random_uuid()::text,'sha256'),'hex'),${businessId}::uuid,array['businesses:read','services:read','availability:read','holds:write','bookings:write','bookings:read'],true) returning id`;
    await tx`insert into booking_api.marketplace_resource_mappings(business_id,resource_type,public_id,resource_id,integration_account_id) values(${businessId}::uuid,'business',${`business-${businessId}`},${businessId}::uuid,${String(accounts[0].id)}::uuid)`;
  });
  return businessId;
}

async function save(sql: Sql, userId: string, input: Record<string, unknown>) {
  const draft = asObject(input.draft, "draft");
  let businessId = typeof input.businessId === "string" ? uuid(input.businessId, "businessId") : await managedBusiness(sql, userId) ?? undefined;
  if (!businessId) businessId = await createDraft(sql, userId, draft);
  if (!await managedBusiness(sql, userId, businessId)) throw new ApiError(403, "onboarding_forbidden", "You cannot manage this business.");
  const business = asObject(draft.business, "business");
  const services = asArray(draft.services, "services", 50);
  const staff = asArray(draft.staff, "staff", 50);
  const hours = asArray(draft.hours, "hours", 7);
  const existing = await sql<Row[]>`select booking_enabled from booking_api.businesses where id=${businessId}::uuid`;
  if (existing[0]?.booking_enabled) throw new ApiError(409, "already_activated", "Use business management after activation.");

  await sql.begin(async tx => {
    await tx`update booking_api.businesses set name=${optionalText(business.name,"business name",160) || "My nail business"}, timezone=${optionalText(business.timezone,"timezone",80) || "America/New_York"}, website_url=${optionalText(business.website,"website",500) || null}, logo_url=${optionalText(business.logoUrl,"logo",1000) || null}, onboarding_updated_at=now(), updated_at=now() where id=${businessId}::uuid`;
    let locationId = typeof draft.locationId === "string" ? uuid(draft.locationId, "locationId") : undefined;
    if (!locationId) {
      const rows = await tx<Row[]>`insert into booking_api.locations(business_id,name,timezone,address_line1,city,region,postal_code,phone) values(${businessId}::uuid,'Main location',${optionalText(business.timezone,"timezone",80) || "America/New_York"},${optionalText(business.addressLine1,"address",250) || null},${optionalText(business.city,"city",120) || null},${optionalText(business.region,"region",80) || null},${optionalText(business.postalCode,"postal code",20) || null},${optionalText(business.phone,"phone",40) || null}) returning id`;
      locationId = String(rows[0].id);
    } else {
      const changed = await tx<Row[]>`update booking_api.locations set timezone=${optionalText(business.timezone,"timezone",80) || "America/New_York"},address_line1=${optionalText(business.addressLine1,"address",250) || null},city=${optionalText(business.city,"city",120) || null},region=${optionalText(business.region,"region",80) || null},postal_code=${optionalText(business.postalCode,"postal code",20) || null},phone=${optionalText(business.phone,"phone",40) || null},updated_at=now() where id=${locationId}::uuid and business_id=${businessId}::uuid returning id`;
      if (!changed[0]) throw new ApiError(403, "onboarding_forbidden", "Location does not belong to this business.");
    }
    await tx`insert into booking_api.marketplace_resource_mappings(business_id,resource_type,public_id,resource_id) values(${businessId}::uuid,'location',${`location-${locationId}`},${locationId}::uuid) on conflict(business_id,resource_type,resource_id) do update set active=true,updated_at=now()`;
    for (const item of services) {
      const id = uuid(item.id, "service id"); const name = requiredText(item.name, "service name", 160);
      const duration = Number(item.durationMinutes); const price = Number(item.priceCents);
      if (!Number.isInteger(duration) || duration <= 0 || duration > 1440 || !Number.isInteger(price) || price < 0) throw new ApiError(400,"invalid_request","Invalid service price or duration.");
      const existingService = await tx<Row[]>`select business_id from booking_api.services where id=${id}::uuid`;
      if (existingService[0] && String(existingService[0].business_id) !== businessId) throw new ApiError(403,"onboarding_forbidden","Service does not belong to this business.");
      await tx`insert into booking_api.services(id,business_id,name,duration_minutes,price_cents,active) values(${id}::uuid,${businessId}::uuid,${name},${duration},${price},${item.active !== false}) on conflict(id) do update set name=excluded.name,duration_minutes=excluded.duration_minutes,price_cents=excluded.price_cents,active=excluded.active,updated_at=now() where services.business_id=${businessId}::uuid`;
      await tx`insert into booking_api.marketplace_resource_mappings(business_id,resource_type,public_id,resource_id) values(${businessId}::uuid,'service',${`service-${id}`},${id}::uuid) on conflict(business_id,resource_type,resource_id) do update set active=true,updated_at=now()`;
      await tx`delete from booking_api.service_prices where business_id=${businessId}::uuid and service_id=${id}::uuid`;
      await tx`insert into booking_api.service_prices(business_id,service_id,location_id,price_cents,currency) values(${businessId}::uuid,${id}::uuid,${locationId}::uuid,${price},'USD')`;
    }
    await tx`delete from booking_api.location_hours where business_id=${businessId}::uuid and location_id=${locationId}::uuid`;
    for (const item of hours) {
      const weekday = Number(item.weekday); const closed = Boolean(item.isClosed);
      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new ApiError(400,"invalid_request","Invalid weekday.");
      const opens = closed ? null : requiredText(item.opensAt,"opening time",8); const closes = closed ? null : requiredText(item.closesAt,"closing time",8);
      await tx`insert into booking_api.location_hours(business_id,location_id,weekday,opens_at,closes_at,is_closed) values(${businessId}::uuid,${locationId}::uuid,${weekday},${opens}::time,${closes}::time,${closed})`;
    }
    for (const person of staff) {
      const staffId = uuid(person.id,"staff id"); const displayName = requiredText(person.displayName,"staff name",160); const bookable = Boolean(person.bookable);
      const existingStaff = await tx<Row[]>`select business_id from booking_api.staff_members where id=${staffId}::uuid`;
      if (existingStaff[0] && String(existingStaff[0].business_id) !== businessId) throw new ApiError(403,"onboarding_forbidden","Staff member does not belong to this business.");
      await tx`insert into booking_api.staff_members(id,business_id,display_name,status) values(${staffId}::uuid,${businessId}::uuid,${displayName},${bookable ? "active" : "inactive"}) on conflict(id) do update set display_name=excluded.display_name,status=excluded.status,updated_at=now() where staff_members.business_id=${businessId}::uuid`;
      await tx`insert into booking_api.marketplace_resource_mappings(business_id,resource_type,public_id,resource_id) values(${businessId}::uuid,'staff',${`staff-${staffId}`},${staffId}::uuid) on conflict(business_id,resource_type,resource_id) do update set active=true,updated_at=now()`;
      await tx`insert into booking_api.staff_location_assignments(business_id,staff_id,location_id,status) values(${businessId}::uuid,${staffId}::uuid,${locationId}::uuid,${bookable ? "active" : "inactive"}) on conflict(staff_id,location_id) do update set status=excluded.status,updated_at=now()`;
      await tx`delete from booking_api.staff_services where business_id=${businessId}::uuid and staff_id=${staffId}::uuid`;
      for (const serviceIdValue of Array.isArray(person.serviceIds) ? person.serviceIds : []) {
        const serviceId = uuid(serviceIdValue,"eligible service");
        const owns = services.some(item => item.id === serviceId);
        if (!owns) throw new ApiError(403,"onboarding_forbidden","Service does not belong to this draft.");
        await tx`insert into booking_api.staff_services(business_id,staff_id,service_id,location_id,active) values(${businessId}::uuid,${staffId}::uuid,${serviceId}::uuid,${locationId}::uuid,true)`;
      }
      await tx`delete from booking_api.staff_schedules where business_id=${businessId}::uuid and staff_id=${staffId}::uuid and location_id=${locationId}::uuid`;
      if (bookable) for (const item of hours.filter(day => !day.isClosed)) {
        await tx`insert into booking_api.staff_schedules(business_id,staff_id,location_id,weekday,starts_at,ends_at) values(${businessId}::uuid,${staffId}::uuid,${locationId}::uuid,${Number(item.weekday)},${requiredText(item.opensAt,"opening time",8)}::time,${requiredText(item.closesAt,"closing time",8)}::time)`;
      }
    }
  });
  return snapshot(sql, userId, businessId);
}

export function createOnboardingHandler(sql: Sql, auth: UserAuthenticator) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response(null,{status:204,headers:corsHeaders});
    let correlation: string = crypto.randomUUID();
    try {
      correlation = correlationId(request.headers);
      if (request.method !== "POST") return jsonResponse({ok:false,error:{code:"method_not_allowed",message:"POST required",retryable:false},correlationId:correlation},405,correlation,{allow:"POST, OPTIONS"});
      const user = await auth.authenticate(request);
      const input = asObject(await request.json(), "request");
      const operation = input.operation as OnboardingOperation;
      if (!["get","save","activate"].includes(operation)) throw new ApiError(400,"invalid_request","Invalid operation.");
      if (operation === "save") return successResponse(await save(sql,user.id,input),200,correlation);
      const requested = typeof input.businessId === "string" ? uuid(input.businessId,"businessId") : undefined;
      const businessId = await managedBusiness(sql,user.id,requested);
      if (!businessId) return successResponse({draft:null,readiness:null},200,correlation);
      if (operation === "activate") {
        const rows = await sql<Row[]>`select booking_api.activate_business_bookings(${user.id}::uuid,${businessId}::uuid) result`;
        const data = await snapshot(sql,user.id,businessId);
        return successResponse({...data,readiness:rows[0].result},200,correlation);
      }
      return successResponse(await snapshot(sql,user.id,businessId),200,correlation);
    } catch (error) { return errorResponse(error,correlation); }
  };
}

export function createOnboardingDatabase(databaseUrl = Deno.env.get("SUPABASE_DB_URL")): Sql {
  if (!databaseUrl) throw new Error("Missing SUPABASE_DB_URL");
  return postgres(databaseUrl,{prepare:false,max:2,idle_timeout:20,connect_timeout:10});
}
