begin;

create extension if not exists pgtap with schema extensions;
set search_path = booking_api, extensions, public;

select plan(19);

insert into booking_api.businesses (slug, name, timezone)
values ('booking-core-test', 'Booking Core Test', 'UTC')
returning id as business_id \gset

insert into booking_api.locations (
  business_id, name, timezone, booking_interval_minutes,
  minimum_notice_minutes, maximum_advance_days
) values (:'business_id', 'Test Location', 'UTC', 15, 0, 30)
returning id as location_id \gset

insert into booking_api.staff_members (business_id, display_name)
values (:'business_id', 'Test Staff')
returning id as staff_id \gset

insert into booking_api.staff_members (business_id, display_name)
values (:'business_id', 'Second Test Staff')
returning id as second_staff_id \gset

insert into booking_api.staff_location_assignments (business_id, staff_id, location_id)
values (:'business_id', :'staff_id', :'location_id');

insert into booking_api.staff_location_assignments (business_id, staff_id, location_id)
values (:'business_id', :'second_staff_id', :'location_id');

insert into booking_api.services (business_id, external_ref, name, duration_minutes, price_cents)
values (:'business_id', 'test-service', 'Test Service', 60, 5000)
returning id as service_id \gset

insert into booking_api.service_prices (
  business_id, service_id, location_id, price_cents, currency,
  effective_range
) values (
  :'business_id', :'service_id', :'location_id', 4500, 'USD',
  tstzrange(now() - interval '1 day', null, '[)')
);

select is(
  (select row(p.price_cents, p.currency)::text
     from booking_api.service_price(
       :'business_id', :'location_id', null, :'service_id', now()
     ) p),
  row(4500, 'USD'::text)::text,
  'location pricing resolves effective integer cents and currency'
);

insert into booking_api.staff_services (business_id, staff_id, service_id, location_id)
values (:'business_id', :'staff_id', :'service_id', :'location_id');

insert into booking_api.staff_services (business_id, staff_id, service_id, location_id)
values (:'business_id', :'second_staff_id', :'service_id', :'location_id');

insert into booking_api.integration_accounts (
  name, client_id, client_secret_hash, business_id
) values ('Test Account', 'booking-core-test', 'not-a-real-secret', :'business_id')
returning id as account_id \gset

select (
  date_trunc('day', now() at time zone 'UTC') + interval '2 days 10 hours'
) at time zone 'UTC' as start_at \gset

insert into booking_api.location_hours (business_id, location_id, weekday, opens_at, closes_at)
values (
  :'business_id', :'location_id',
  extract(dow from :'start_at'::timestamptz at time zone 'UTC')::smallint,
  '09:00', '18:00'
);

insert into booking_api.staff_schedules (
  business_id, staff_id, location_id, weekday, starts_at, ends_at,
  effective_dates
) values (
  :'business_id', :'staff_id', :'location_id',
  extract(dow from :'start_at'::timestamptz at time zone 'UTC')::smallint,
  '09:00', '18:00', daterange(current_date, current_date + 30, '[)')
);

insert into booking_api.staff_schedules (
  business_id, staff_id, location_id, weekday, starts_at, ends_at,
  effective_dates
) values (
  :'business_id', :'second_staff_id', :'location_id',
  extract(dow from :'start_at'::timestamptz at time zone 'UTC')::smallint,
  '09:00', '18:00', daterange(current_date, current_date + 30, '[)')
);

select is(
  booking_api.service_duration_minutes(:'business_id', :'location_id', :'staff_id', :'service_id'),
  60,
  'staff/service eligibility derives authoritative duration'
);

select booking_api.create_hold(
  :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
  :'start_at', 'hold-1', 'corr-hold-1', 300
) as hold_one \gset

select ok((:'hold_one'::jsonb ->> 'ok')::boolean, 'hold is created');
select ok((booking_api.create_hold(
  :'account_id', :'business_id', :'location_id', :'second_staff_id', :'service_id',
  :'start_at', 'hold-second-resource', 'corr-second-resource', 300
) ->> 'ok')::boolean, 'same time can be held independently on another staff resource');
select is(
  booking_api.create_hold(
    :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
    :'start_at', 'hold-1', 'corr-hold-1', 300
  ),
  :'hold_one'::jsonb,
  'identical idempotent retry returns original response'
);

select throws_ok(
  format(
    'select booking_api.create_hold(%L::uuid,%L::uuid,%L::uuid,%L::uuid,%L::uuid,%L::timestamptz,%L,%L,300)',
    :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
    (:'start_at'::timestamptz + interval '15 minutes')::text,
    'hold-1', 'corr-changed'
  ),
  '22023',
  'idempotency_key_reused_with_different_request',
  'idempotency key rejects a changed request'
);

select ok(not (booking_api.create_hold(
  :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
  :'start_at'::timestamptz + interval '30 minutes', 'hold-overlap', 'corr-overlap', 300
) ->> 'ok')::boolean, 'overlapping hold is rejected');

select booking_api.create_booking(
  :'account_id', :'business_id', (:'hold_one'::jsonb ->> 'hold_id')::uuid,
  'opaque-customer', 'booking-1', 'corr-booking-1'
) as booking_one \gset

select ok((:'booking_one'::jsonb ->> 'ok')::boolean, 'hold converts to booking');
select is(
  (select kind from booking_api.reservations where id = (:'hold_one'::jsonb ->> 'hold_id')::uuid),
  'BOOKING',
  'converted reservation remains the authoritative live range'
);
select ok(not (booking_api.create_hold(
  :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
  :'start_at'::timestamptz + interval '30 minutes', 'hold-vs-booking', 'corr-vs-booking', 300
) ->> 'ok')::boolean, 'booking rejects an overlapping hold');

select booking_api.reschedule_booking(
  :'account_id', :'business_id', (:'booking_one'::jsonb ->> 'booking_id')::uuid,
  :'location_id', :'staff_id', :'start_at'::timestamptz + interval '2 hours',
  'reschedule-1', 'corr-reschedule-1'
) as rescheduled_booking \gset
select ok((:'rescheduled_booking'::jsonb ->> 'ok')::boolean, 'booking rescheduling succeeds');
select is(
  (select starts_at from booking_api.bookings where id = (:'booking_one'::jsonb ->> 'booking_id')::uuid),
  :'start_at'::timestamptz + interval '2 hours',
  'reschedule moves the authoritative booking range'
);

select ok((booking_api.cancel_booking(
  :'account_id', :'business_id', (:'booking_one'::jsonb ->> 'booking_id')::uuid,
  'cancel-1', 'corr-cancel-1'
) ->> 'ok')::boolean, 'cancellation succeeds');
select is(
  (select status from booking_api.reservations where id = (:'hold_one'::jsonb ->> 'hold_id')::uuid),
  'CANCELLED',
  'cancellation releases the reservation range'
);

select booking_api.create_hold(
  :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
  :'start_at', 'hold-after-cancel', 'corr-after-cancel', 300
) as hold_after_cancel \gset
select ok((:'hold_after_cancel'::jsonb ->> 'ok')::boolean, 'cancelled range can be held again');

select booking_api.create_hold(
  :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
  :'start_at'::timestamptz + interval '2 hours', 'hold-expire', 'corr-expire', 300
) as expiring_hold \gset
update booking_api.reservations set expires_at = now() - interval '1 second'
where id = (:'expiring_hold'::jsonb ->> 'hold_id')::uuid;
select booking_api.expire_holds();
select is(
  (select status from booking_api.reservations where id = (:'expiring_hold'::jsonb ->> 'hold_id')::uuid),
  'EXPIRED',
  'expired hold stops being live before asynchronous cleanup'
);

insert into booking_api.blackouts (business_id, location_id, staff_id, time_range, reason)
values (
  :'business_id', :'location_id', :'staff_id',
  tstzrange(:'start_at'::timestamptz + interval '4 hours', :'start_at'::timestamptz + interval '5 hours', '[)'),
  'test blackout'
);
select throws_ok(
  format(
    'select booking_api.create_hold(%L::uuid,%L::uuid,%L::uuid,%L::uuid,%L::uuid,%L::timestamptz,%L,%L,300)',
    :'account_id', :'business_id', :'location_id', :'staff_id', :'service_id',
    (:'start_at'::timestamptz + interval '4 hours')::text,
    'hold-blackout', 'corr-blackout'
  ),
  'P0001', 'blackout_conflict', 'blackout excludes availability'
);

insert into booking_api.businesses (slug, name, timezone)
values ('booking-core-isolation', 'Isolation Test', 'UTC')
returning id as other_business_id \gset
select throws_ok(
  format(
    'select booking_api.get_availability(%L::uuid,%L::uuid,%L::uuid,%L::uuid,%L::timestamptz,%L::timestamptz,null)',
    :'account_id', :'other_business_id', :'location_id', :'service_id',
    :'start_at', (:'start_at'::timestamptz + interval '1 day')::text
  ),
  '42501', 'account_scope_forbidden', 'integration account cannot cross business scope'
);

select ok(
  exists (
    select 1 from booking_api.get_availability(
      :'account_id', :'business_id', :'location_id', :'service_id',
      :'start_at', :'start_at'::timestamptz + interval '8 hours', :'staff_id'
    )
  ),
  'timezone-aware calculated availability returns normalized candidates'
);

select * from finish();
rollback;
