begin;

create extension if not exists pgtap with schema extensions;
set search_path = booking_api, extensions, public;

select plan(8);

select is(
  (select count(*)::integer
     from booking_api.staff_members s
     join booking_api.businesses b on b.id = s.business_id
    where b.slug = 'kim-nails-stonecrest'
      and s.external_ref = 'kim-nails-initial-booking-staff'
      and s.status = 'active'),
  1,
  'rerun preserves exactly one active Kim Nails booking staff member'
);

select is(
  (select count(*)::integer
     from booking_api.marketplace_resource_mappings m
     join booking_api.businesses b on b.id = m.business_id
    where b.slug = 'kim-nails-stonecrest'
      and m.resource_type = 'staff'
      and m.public_id = 'kim-nails-booking-specialist'
      and m.active),
  1,
  'rerun preserves exactly one active public staff mapping'
);

select is(
  (select count(*)::integer
     from booking_api.staff_location_assignments a
     join booking_api.staff_members s on s.id = a.staff_id
     join booking_api.locations l on l.id = a.location_id
    where s.external_ref = 'kim-nails-initial-booking-staff'
      and l.name = 'Stonecrest'
      and a.status = 'active'),
  1,
  'rerun preserves exactly one active Stonecrest assignment'
);

select is(
  (select count(*)::integer
     from booking_api.staff_services ss
     join booking_api.staff_members st on st.id = ss.staff_id
     join booking_api.services s on s.id = ss.service_id
    where st.external_ref = 'kim-nails-initial-booking-staff'
      and s.external_ref in (
        'kim-nails-gel-manicure',
        'kim-nails-deluxe-spa-pedicure'
      )
      and ss.active),
  2,
  'rerun preserves eligibility for exactly both approved services'
);

select is(
  (select count(*)::integer
     from booking_api.location_hours h
     join booking_api.locations l on l.id = h.location_id
     join booking_api.businesses b on b.id = h.business_id
    where b.slug = 'kim-nails-stonecrest' and l.name = 'Stonecrest'),
  7,
  'rerun preserves one location-hours row per weekday'
);

select is(
  (select count(*)::integer
     from booking_api.staff_schedules sc
     join booking_api.staff_members s on s.id = sc.staff_id
    where s.external_ref = 'kim-nails-initial-booking-staff'
      and sc.status = 'active'
      and sc.starts_at = '10:00'::time
      and sc.ends_at = '18:00'::time),
  6,
  'rerun preserves six active Monday-Saturday schedule rows'
);

select is(
  (select a.capabilities
     from booking_api.integration_accounts a
    where a.client_id = 'kims-nails-bff'),
  array[
    'businesses:read', 'services:read', 'availability:read',
    'holds:write', 'bookings:read', 'bookings:write'
  ]::text[],
  'Kim integration account has only the booking-flow capabilities'
);

select ok(
  not exists (
    select 1
      from booking_api.staff_schedules sc
      join booking_api.staff_members s on s.id = sc.staff_id
      join booking_api.location_hours h
        on h.location_id = sc.location_id and h.weekday = sc.weekday
     where s.external_ref = 'kim-nails-initial-booking-staff'
       and (h.is_closed or sc.starts_at < h.opens_at or sc.ends_at > h.closes_at)
  ),
  'every active Kim staff schedule fits within Stonecrest hours'
);

select * from finish();
rollback;
