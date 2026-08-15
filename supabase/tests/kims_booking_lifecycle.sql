begin;

create extension if not exists pgtap with schema extensions;
set search_path = booking_api, extensions, public;

select plan(10);

insert into booking_api.businesses (slug, name, timezone)
values ('kims-readiness-test', 'Kim Readiness Test', 'UTC')
returning id as business_id \gset

insert into booking_api.locations (
  business_id, name, timezone, booking_interval_minutes,
  minimum_notice_minutes, maximum_advance_days
) values (:'business_id', 'Stonecrest Test', 'UTC', 15, 0, 30)
returning id as location_id \gset

insert into booking_api.staff_members (business_id, external_ref, display_name)
values (:'business_id', 'kims-test-specialist', 'Kim Test Specialist')
returning id as staff_id \gset

insert into booking_api.staff_location_assignments (
  business_id, staff_id, location_id, status
) values (:'business_id', :'staff_id', :'location_id', 'active');

insert into booking_api.services (
  business_id, external_ref, name, duration_minutes, price_cents
) values (:'business_id', 'kims-test-service', 'Kim Test Service', 60, 4500)
returning id as service_id \gset

insert into booking_api.service_prices (
  business_id, service_id, location_id, price_cents, currency, effective_range
) values (
  :'business_id', :'service_id', :'location_id', 4500, 'USD',
  tstzrange(now() - interval '1 day', null, '[)')
);

insert into booking_api.staff_services (
  business_id, staff_id, service_id, location_id
) values (:'business_id', :'staff_id', :'service_id', :'location_id');

insert into booking_api.integration_accounts (
  name, client_id, client_secret_hash, business_id, capabilities
) values (
  'Kim Readiness Test', 'kims-readiness-test', 'not-a-real-secret', :'business_id',
  array['businesses:read', 'services:read', 'availability:read',
        'holds:write', 'bookings:read', 'bookings:write']
)
returning id as account_id \gset

select (
  date_trunc('day', now() at time zone 'UTC') + interval '2 days'
) at time zone 'UTC' as test_day \gset

insert into booking_api.location_hours (
  business_id, location_id, weekday, opens_at, closes_at
)
select :'business_id', :'location_id', weekday, '08:00', '19:00'
  from generate_series(0, 6) as day(weekday);

insert into booking_api.staff_schedules (
  business_id, staff_id, location_id, weekday, starts_at, ends_at,
  effective_dates
)
select :'business_id', :'staff_id', :'location_id', weekday, '09:00', '18:00',
       daterange(current_date, current_date + 30, '[)')
  from generate_series(0, 6) as day(weekday);

-- Schedule boundaries are inclusive at opening and closing for [start, end).
select lives_ok(
  format(
    'select booking_api.assert_staff_available(%L::uuid,%L::uuid,%L::uuid,%L::uuid,tstzrange(%L::timestamptz,%L::timestamptz,''[)''),null)',
    :'business_id', :'location_id', :'staff_id', :'service_id',
    (:'test_day'::timestamptz + interval '9 hours')::text,
    (:'test_day'::timestamptz + interval '10 hours')::text
  ),
  'appointment starting exactly at schedule opening is allowed'
);

select lives_ok(
  format(
    'select booking_api.assert_staff_available(%L::uuid,%L::uuid,%L::uuid,%L::uuid,tstzrange(%L::timestamptz,%L::timestamptz,''[)''),null)',
    :'business_id', :'location_id', :'staff_id', :'service_id',
    (:'test_day'::timestamptz + interval '17 hours')::text,
    (:'test_day'::timestamptz + interval '18 hours')::text
  ),
  'appointment ending exactly at schedule closing is allowed'
);

select throws_ok(
  format(
    'select booking_api.assert_staff_available(%L::uuid,%L::uuid,%L::uuid,%L::uuid,tstzrange(%L::timestamptz,%L::timestamptz,''[)''),null)',
    :'business_id', :'location_id', :'staff_id', :'service_id',
    (:'test_day'::timestamptz + interval '8 hours 45 minutes')::text,
    (:'test_day'::timestamptz + interval '9 hours 45 minutes')::text
  ),
  'P0001', 'outside_staff_schedule',
  'appointment beginning before schedule opening is rejected'
);

select throws_ok(
  format(
    'select booking_api.assert_staff_available(%L::uuid,%L::uuid,%L::uuid,%L::uuid,tstzrange(%L::timestamptz,%L::timestamptz,''[)''),null)',
    :'business_id', :'location_id', :'staff_id', :'service_id',
    (:'test_day'::timestamptz + interval '17 hours 15 minutes')::text,
    (:'test_day'::timestamptz + interval '18 hours 15 minutes')::text
  ),
  'P0001', 'outside_staff_schedule',
  'appointment ending after schedule closing is rejected'
);

-- Create two confirmed bookings with an open hour between them.
select booking_api.create_hold(
  :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
  :'test_day'::timestamptz + interval '9 hours',
  'kims-first-hold', 'kims-first-hold-correlation', 300
) as first_hold \gset
select booking_api.create_booking(
  :'account_id', :'business_id', (:'first_hold'::jsonb ->> 'hold_id')::uuid,
  'customer-one', 'kims-first-booking', 'kims-first-booking-correlation'
) as first_booking \gset

select booking_api.create_hold(
  :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
  :'test_day'::timestamptz + interval '11 hours',
  'kims-second-hold', 'kims-second-hold-correlation', 300
) as second_hold \gset
select booking_api.create_booking(
  :'account_id', :'business_id', (:'second_hold'::jsonb ->> 'hold_id')::uuid,
  'customer-two', 'kims-second-booking', 'kims-second-booking-correlation'
) as second_booking \gset

select ok(
  not (booking_api.reschedule_booking(
    :'account_id', :'business_id',
    (:'first_booking'::jsonb ->> 'booking_id')::uuid,
    :'location_id', :'staff_id', :'test_day'::timestamptz + interval '11 hours',
    'kims-reschedule-conflict', 'kims-reschedule-conflict-correlation'
  ) ->> 'ok')::boolean,
  'reschedule into an occupied reservation range is rejected'
);

select ok(
  (booking_api.reschedule_booking(
    :'account_id', :'business_id',
    (:'first_booking'::jsonb ->> 'booking_id')::uuid,
    :'location_id', :'staff_id', :'test_day'::timestamptz + interval '10 hours',
    'kims-reschedule-free', 'kims-reschedule-free-correlation'
  ) ->> 'ok')::boolean,
  'reschedule into a free range succeeds'
);

-- A split shift must not advertise the one-hour gap.
delete from booking_api.staff_schedules
 where business_id = :'business_id' and staff_id = :'staff_id';
insert into booking_api.staff_schedules (
  business_id, staff_id, location_id, weekday, starts_at, ends_at,
  effective_dates
)
select :'business_id', :'staff_id', :'location_id', weekday, block.starts_at, block.ends_at,
       daterange(current_date, current_date + 30, '[)')
  from generate_series(0, 6) as day(weekday)
 cross join (values ('09:00'::time, '12:00'::time), ('13:00'::time, '18:00'::time)) block(starts_at, ends_at);

select ok(
  not exists (
    select 1
      from booking_api.get_availability(
        :'account_id', :'business_id', :'location_id', :'service_id',
        :'test_day'::timestamptz + interval '12 hours',
        :'test_day'::timestamptz + interval '14 hours', :'staff_id'
      ) a
     where a.starts_at < :'test_day'::timestamptz + interval '13 hours'
  ),
  'a gap between staff schedule blocks is not offered as availability'
);

select booking_api.create_hold(
  :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
  :'test_day'::timestamptz + interval '14 hours',
  'kims-competing-hold', 'kims-competing-hold-correlation', 300
) as competing_hold \gset

select throws_ok(
  format(
    'insert into booking_api.reservations (business_id,location_id,staff_id,service_id,account_id,kind,status,time_range,expires_at,created_by_type,created_by_id,correlation_id,idempotency_key) values (%L::uuid,%L::uuid,%L::uuid,%L::uuid,%L::uuid,''BOOKING'',''ACTIVE'',tstzrange(%L::timestamptz,%L::timestamptz,''[)''),null,''SERVICE'',%L::uuid,''competing-booking-correlation'',''competing-booking'')',
    :'business_id', :'location_id', :'staff_id', :'service_id', :'account_id',
    (:'test_day'::timestamptz + interval '14 hours 30 minutes')::text,
    (:'test_day'::timestamptz + interval '15 hours 30 minutes')::text,
    :'account_id'
  ),
  '23P01', null,
  'active hold prevents a competing booking reservation'
);

select booking_api.release_hold(
  :'account_id', :'business_id',
  (:'competing_hold'::jsonb ->> 'hold_id')::uuid,
  'kims-release-hold', 'kims-release-hold-correlation'
);
select ok(
  (booking_api.create_hold(
    :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
    :'test_day'::timestamptz + interval '14 hours',
    'kims-after-release', 'kims-after-release-correlation', 300
  ) ->> 'ok')::boolean,
  'released reservation range becomes bookable again'
);

select booking_api.cancel_booking(
  :'account_id', :'business_id',
  (:'first_booking'::jsonb ->> 'booking_id')::uuid,
  'kims-cancel-booking', 'kims-cancel-booking-correlation'
);
select ok(
  (booking_api.create_hold(
    :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
    :'test_day'::timestamptz + interval '10 hours',
    'kims-after-cancel', 'kims-after-cancel-correlation', 300
  ) ->> 'ok')::boolean,
  'cancelled reservation range becomes bookable again'
);

select * from finish();
rollback;
