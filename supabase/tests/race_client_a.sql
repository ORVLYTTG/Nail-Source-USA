create extension if not exists pgtap with schema extensions;
set search_path = booking_api, extensions, public;
select plan(1);
select ok((booking_api.create_hold(
  '10000000-0000-0000-0000-000000000005',
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003',
  '10000000-0000-0000-0000-000000000004',
  (date_trunc('day', now() at time zone 'UTC') + interval '2 days 10 hours') at time zone 'UTC',
  'race-client-a', 'race-correlation-a', 300
) ->> 'ok')::boolean, 'race client A wins reservation');
select * from finish();
