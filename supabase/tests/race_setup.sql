create extension if not exists pgtap with schema extensions;
set search_path = booking_api, extensions, public;
select plan(1);

delete from booking_api.integration_outbox where business_id = '10000000-0000-0000-0000-000000000001';
delete from booking_api.reservations where business_id = '10000000-0000-0000-0000-000000000001';
delete from booking_api.idempotency_records where business_id = '10000000-0000-0000-0000-000000000001';
delete from booking_api.integration_accounts where business_id = '10000000-0000-0000-0000-000000000001';
delete from booking_api.locations where business_id = '10000000-0000-0000-0000-000000000001';
delete from booking_api.services where business_id = '10000000-0000-0000-0000-000000000001';
delete from booking_api.staff_members where business_id = '10000000-0000-0000-0000-000000000001';

insert into booking_api.businesses (id, slug, name, timezone, active)
values ('10000000-0000-0000-0000-000000000001', 'booking-race-test', 'Booking Race Test', 'UTC', true)
on conflict (id) do update
set name = excluded.name, timezone = excluded.timezone, active = true, updated_at = now();
insert into booking_api.locations (
  id, business_id, name, timezone, booking_interval_minutes, minimum_notice_minutes, maximum_advance_days
) values (
  '10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
  'Race Location', 'UTC', 15, 0, 30
);
insert into booking_api.staff_members (id, business_id, display_name)
values ('10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Race Staff');
insert into booking_api.staff_location_assignments (business_id, staff_id, location_id)
values ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002');
insert into booking_api.services (id, business_id, external_ref, name, duration_minutes, price_cents)
values ('10000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'race', 'Race Service', 60, 5000);
insert into booking_api.staff_services (business_id, staff_id, service_id, location_id)
values ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000002');
insert into booking_api.integration_accounts (id, name, client_id, client_secret_hash, business_id)
values ('10000000-0000-0000-0000-000000000005', 'Race Account', 'booking-race-test', 'not-a-real-secret', '10000000-0000-0000-0000-000000000001');
insert into booking_api.location_hours (business_id, location_id, weekday, opens_at, closes_at)
values (
  '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
  extract(dow from (date_trunc('day', now() at time zone 'UTC') + interval '2 days 10 hours'))::smallint,
  '09:00', '18:00'
);
insert into booking_api.staff_schedules (business_id, staff_id, location_id, weekday, starts_at, ends_at, effective_dates)
values (
  '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003',
  '10000000-0000-0000-0000-000000000002',
  extract(dow from (date_trunc('day', now() at time zone 'UTC') + interval '2 days 10 hours'))::smallint,
  '09:00', '18:00', daterange(current_date, current_date + 30, '[)')
);

select pass('race fixture created');
select * from finish();
