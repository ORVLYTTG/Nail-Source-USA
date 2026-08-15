-- Deterministic operational configuration for Kim Nails at Stonecrest.
-- Nail Source remains authoritative for staff eligibility, schedules,
-- availability, reservations, and booking lifecycle state.
do $$
declare
  v_business_id uuid;
  v_location_id uuid;
  v_staff_id uuid;
  v_account_id uuid;
  v_service_ids uuid[];
begin
  select b.id into v_business_id
    from booking_api.businesses b
   where b.slug = 'kim-nails-stonecrest' and b.active;
  if v_business_id is null then
    raise exception 'Kim Nails tenant is missing';
  end if;

  select m.resource_id into v_location_id
    from booking_api.marketplace_resource_mappings m
    join booking_api.locations l
      on l.id = m.resource_id and l.business_id = m.business_id
   where m.business_id = v_business_id
     and m.resource_type = 'location'
     and m.public_id = 'kim-nails-stonecrest-mall-pkwy'
     and m.active
     and l.status = 'active';
  if v_location_id is null then
    raise exception 'Kim Nails Stonecrest location mapping is missing';
  end if;

  select a.id into v_account_id
    from booking_api.integration_accounts a
   where a.business_id = v_business_id
     and a.client_id = 'kims-nails-bff';
  if v_account_id is null then
    raise exception 'Kim Nails integration account is missing';
  end if;

  select array_agg(s.id order by s.external_ref) into v_service_ids
    from booking_api.services s
   where s.business_id = v_business_id
     and s.external_ref in (
       'kim-nails-deluxe-spa-pedicure',
       'kim-nails-gel-manicure'
     )
     and s.active;
  if coalesce(cardinality(v_service_ids), 0) <> 2 then
    raise exception 'Kim Nails approved booking catalog is incomplete';
  end if;

  insert into booking_api.staff_members (
    business_id, external_ref, display_name, status
  ) values (
    v_business_id, 'kim-nails-initial-booking-staff',
    'Kim Nails Booking Specialist', 'active'
  )
  on conflict (business_id, external_ref) do update
    set display_name = excluded.display_name,
        status = 'active',
        updated_at = now()
  returning id into v_staff_id;

  insert into booking_api.marketplace_resource_mappings (
    business_id, resource_type, public_id, resource_id, active
  ) values (
    v_business_id, 'staff', 'kim-nails-booking-specialist', v_staff_id, true
  )
  on conflict (resource_type, public_id) do update
    set business_id = excluded.business_id,
        resource_id = excluded.resource_id,
        active = true,
        updated_at = now();

  insert into booking_api.staff_location_assignments (
    business_id, staff_id, location_id, status
  ) values (
    v_business_id, v_staff_id, v_location_id, 'active'
  )
  on conflict (staff_id, location_id) do update
    set business_id = excluded.business_id,
        status = 'active',
        updated_at = now();

  insert into booking_api.staff_services (
    business_id, staff_id, service_id, location_id, active,
    duration_override_minutes
  )
  select v_business_id, v_staff_id, service_id, v_location_id, true, null
    from unnest(v_service_ids) as approved(service_id)
  on conflict (staff_id, service_id, location_id) do update
    set business_id = excluded.business_id,
        active = true,
        duration_override_minutes = null,
        updated_at = now();

  -- Stonecrest is open Monday-Saturday 10:00-19:00 and closed Sunday.
  insert into booking_api.location_hours (
    business_id, location_id, weekday, opens_at, closes_at, is_closed
  )
  select v_business_id, v_location_id, day.weekday,
         case when day.weekday = 0 then null else '10:00'::time end,
         case when day.weekday = 0 then null else '19:00'::time end,
         day.weekday = 0
    from generate_series(0, 6) as day(weekday)
  on conflict (location_id, weekday) do update
    set business_id = excluded.business_id,
        opens_at = excluded.opens_at,
        closes_at = excluded.closes_at,
        is_closed = excluded.is_closed,
        updated_at = now();

  -- This migration owns the schedule for its dedicated validation staff row.
  -- Replacing those rows makes reruns deterministic without touching other staff.
  delete from booking_api.staff_schedules
   where business_id = v_business_id
     and staff_id = v_staff_id
     and location_id = v_location_id;

  insert into booking_api.staff_schedules (
    business_id, staff_id, location_id, weekday, starts_at, ends_at,
    effective_dates, status
  )
  select v_business_id, v_staff_id, v_location_id, day.weekday,
         '10:00'::time, '18:00'::time,
         daterange('2026-08-15'::date, null, '[)'), 'active'
    from generate_series(1, 6) as day(weekday);

  update booking_api.integration_accounts
     set capabilities = array[
       'businesses:read',
       'services:read',
       'availability:read',
       'holds:write',
       'bookings:read',
       'bookings:write'
     ]::text[],
         active = true
   where id = v_account_id;
end
$$;
