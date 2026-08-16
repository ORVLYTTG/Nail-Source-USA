-- Secure, draft-first business onboarding over the authoritative booking model.
-- The private booking_api schema remains inaccessible to browser roles; the
-- onboarding Edge Function calls these routines with the authenticated user ID.

alter table booking_api.businesses
  add column website_url text,
  add column logo_url text,
  add column booking_enabled boolean not null default false,
  add column onboarding_updated_at timestamptz;

create or replace function booking_api.can_manage_business(p_user_id uuid, p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = booking_api, pg_catalog
as $$
  select exists (
    select 1
      from booking_api.business_memberships m
     where m.user_id = p_user_id
       and m.business_id = p_business_id
       and m.status = 'active'
       and m.role = any (array['owner', 'admin', 'manager'])
  );
$$;

create or replace function booking_api.onboarding_readiness(p_business_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = booking_api, pg_catalog
as $$
declare
  v_identity boolean;
  v_location boolean;
  v_services boolean;
  v_staff boolean;
  v_schedule boolean;
  v_configuration boolean;
  v_completed integer;
  v_blockers jsonb := '[]'::jsonb;
begin
  select coalesce(length(trim(b.name)) > 1, false)
    into v_identity
    from booking_api.businesses b
   where b.id = p_business_id and b.active;
  v_identity := coalesce(v_identity, false);

  select exists (
    select 1 from booking_api.locations l
     where l.business_id = p_business_id and l.status = 'active'
       and nullif(trim(l.address_line1), '') is not null
       and nullif(trim(l.city), '') is not null
       and nullif(trim(l.region), '') is not null
       and nullif(trim(l.postal_code), '') is not null
       and nullif(trim(l.timezone), '') is not null
  ) into v_location;

  select exists (select 1 from booking_api.services s where s.business_id = p_business_id and s.active)
     and not exists (
       select 1 from booking_api.services s
        where s.business_id = p_business_id and s.active
          and (s.duration_minutes <= 0 or not exists (
            select 1 from booking_api.service_prices p
             where p.business_id = p_business_id and p.service_id = s.id
               and p.price_cents >= 0 and p.currency = 'USD' and p.effective_range @> now()
          ))
     ) into v_services;

  select exists (
    select 1
      from booking_api.staff_members s
      join booking_api.staff_location_assignments a
        on a.staff_id = s.id and a.business_id = s.business_id and a.status = 'active'
      join booking_api.staff_services ss
        on ss.staff_id = s.id and ss.business_id = s.business_id and ss.active
      join booking_api.services svc on svc.id = ss.service_id and svc.active
     where s.business_id = p_business_id and s.status = 'active'
  ) into v_staff;

  select exists (
    select 1
      from booking_api.staff_schedules ss
      join booking_api.staff_members s on s.id = ss.staff_id and s.status = 'active'
      join booking_api.location_hours h
        on h.location_id = ss.location_id and h.weekday = ss.weekday and not h.is_closed
     where ss.business_id = p_business_id and ss.status = 'active'
       and ss.starts_at < ss.ends_at and ss.starts_at >= h.opens_at and ss.ends_at <= h.closes_at
  ) into v_schedule;

  select exists (
    select 1 from booking_api.locations l
     where l.business_id = p_business_id and l.status = 'active'
       and l.booking_interval_minutes between 5 and 240
       and l.maximum_advance_days between 1 and 730
  ) and exists (
    select 1
      from booking_api.marketplace_resource_mappings m
      join booking_api.integration_accounts a on a.id = m.integration_account_id and a.active
     where m.business_id = p_business_id and m.resource_type = 'business'
       and m.resource_id = p_business_id and m.active
  ) into v_configuration;

  if not v_identity then v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','BUSINESS_IDENTITY_INCOMPLETE','message','Add your business name.','section','business')); end if;
  if not v_location then v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','LOCATION_INCOMPLETE','message','Add a complete business address.','section','business')); end if;
  if not v_services then v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','SERVICE_SETUP_INCOMPLETE','message','Add an active service with a valid price and duration.','section','services')); end if;
  if not v_staff then v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','NO_BOOKABLE_STAFF','message','Add someone customers can book and choose their services.','section','staff')); end if;
  if not v_schedule then v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','MISSING_SCHEDULE','message','Add working hours to start accepting appointments.','section','hours')); end if;
  if not v_configuration then v_blockers := v_blockers || jsonb_build_array(jsonb_build_object('code','BOOKING_CONFIGURATION_INCOMPLETE','message','Complete the booking settings for your location.','section','business')); end if;

  v_completed := v_identity::integer + v_location::integer + v_services::integer + v_staff::integer + v_schedule::integer + v_configuration::integer;
  return jsonb_build_object(
    'ready', v_completed = 6,
    'percentage', round(v_completed * 100.0 / 6),
    'blockers', v_blockers,
    'checks', jsonb_build_object('identity',v_identity,'location',v_location,'services',v_services,'staff',v_staff,'schedule',v_schedule,'configuration',v_configuration)
  );
end;
$$;

-- Preserve only tenants that satisfy the same deterministic readiness rule as
-- new activations. An integration account alone is not evidence that a tenant
-- is safe to expose to booking traffic. Newly-created businesses remain off.
update booking_api.businesses b
   set booking_enabled = true
 where b.active
   and coalesce((booking_api.onboarding_readiness(b.id)->>'ready')::boolean, false);

create or replace function booking_api.activate_business_bookings(p_user_id uuid, p_business_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = booking_api, pg_catalog
as $$
declare v_readiness jsonb;
begin
  if not booking_api.can_manage_business(p_user_id, p_business_id) then
    raise exception 'onboarding_forbidden' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_business_id::text, 0));
  v_readiness := booking_api.onboarding_readiness(p_business_id);
  if not coalesce((v_readiness->>'ready')::boolean, false) then
    raise exception 'onboarding_not_ready' using errcode = 'P0001', detail = v_readiness::text;
  end if;
  update booking_api.businesses
     set booking_enabled = true, updated_at = now(), onboarding_updated_at = now()
   where id = p_business_id;
  return v_readiness || jsonb_build_object('bookingEnabled', true);
end;
$$;

revoke all on function booking_api.can_manage_business(uuid, uuid) from public, anon, authenticated;
revoke all on function booking_api.onboarding_readiness(uuid) from public, anon, authenticated;
revoke all on function booking_api.activate_business_bookings(uuid, uuid) from public, anon, authenticated;
grant execute on function booking_api.can_manage_business(uuid, uuid) to service_role;
grant execute on function booking_api.onboarding_readiness(uuid) to service_role;
grant execute on function booking_api.activate_business_bookings(uuid, uuid) to service_role;

comment on column booking_api.businesses.booking_enabled is
  'Authoritative activation gate. May only be enabled by activate_business_bookings after readiness passes.';
