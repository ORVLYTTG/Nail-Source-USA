begin;

create extension if not exists pgtap with schema extensions;
set search_path = booking_api, extensions, public;

select plan(6);

select is(
  (select count(*)::integer
     from booking_api.staff_members s
     join booking_api.businesses b on b.id = s.business_id
    where b.slug = 'kim-nails-stonecrest'
      and s.external_ref = 'kim-nails-initial-booking-staff'),
  0,
  'provisioning does not invent a Kim Nails staff member'
);

select is(
  (select count(*)::integer
     from booking_api.marketplace_resource_mappings m
     join booking_api.businesses b on b.id = m.business_id
    where b.slug = 'kim-nails-stonecrest'
      and m.resource_type = 'staff'
      and m.public_id = 'kim-nails-booking-specialist'),
  0,
  'provisioning does not invent a public staff mapping'
);

select is(
  (select count(*)::integer
     from booking_api.location_hours h
     join booking_api.businesses b on b.id = h.business_id
    where b.slug = 'kim-nails-stonecrest'),
  0,
  'provisioning does not invent location hours'
);

select is(
  (select count(*)::integer
     from booking_api.staff_schedules sc
     join booking_api.businesses b on b.id = sc.business_id
    where b.slug = 'kim-nails-stonecrest'),
  0,
  'provisioning does not invent staff schedules'
);

select is(
  (select count(*)::integer
     from booking_api.staff_services ss
     join booking_api.businesses b on b.id = ss.business_id
    where b.slug = 'kim-nails-stonecrest'),
  0,
  'provisioning does not invent staff/service eligibility'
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

select * from finish();
rollback;
