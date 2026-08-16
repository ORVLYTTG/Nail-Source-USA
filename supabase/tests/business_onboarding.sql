begin;

create extension if not exists pgtap with schema extensions;
set search_path = booking_api, extensions, public;

select plan(10);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password)
values
  ('91000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner-onboarding@example.test', ''),
  ('91000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'stranger-onboarding@example.test', '');

insert into booking_api.businesses (slug,name,timezone,booking_enabled)
values ('onboarding-test','Onboarding Test','UTC',false)
returning id business_id \gset

insert into booking_api.business_memberships(business_id,user_id,role,status)
values (:'business_id','91000000-0000-4000-8000-000000000001','owner','active');

select isnt((booking_api.onboarding_readiness(:'business_id')->>'ready')::boolean,true,'empty business is not ready');
select throws_ok(
  format('select booking_api.activate_business_bookings(%L::uuid,%L::uuid)','91000000-0000-4000-8000-000000000002',:'business_id'),
  'P0001','onboarding_forbidden','unauthorized user cannot activate another business'
);
select throws_ok(
  format('select booking_api.activate_business_bookings(%L::uuid,%L::uuid)','91000000-0000-4000-8000-000000000001',:'business_id'),
  'P0001','onboarding_not_ready','activation cannot bypass readiness'
);
select isnt((select booking_enabled from booking_api.businesses where id=:'business_id'),true,'draft changes do not activate booking');

insert into booking_api.locations(business_id,name,timezone,address_line1,city,region,postal_code)
values (:'business_id','Main','UTC','10 Main St','Boston','MA','02110') returning id location_id \gset
insert into booking_api.services(business_id,name,duration_minutes,price_cents) values(:'business_id','Manicure',30,3000) returning id service_id \gset
insert into booking_api.service_prices(business_id,service_id,location_id,price_cents,currency) values(:'business_id',:'service_id',:'location_id',3000,'USD');
insert into booking_api.staff_members(business_id,display_name) values(:'business_id','Owner') returning id staff_id \gset
insert into booking_api.staff_location_assignments(business_id,staff_id,location_id) values(:'business_id',:'staff_id',:'location_id');

select isnt((booking_api.onboarding_readiness(:'business_id')->>'ready')::boolean,true,'staff without service eligibility is not ready');

insert into booking_api.staff_services(business_id,staff_id,service_id,location_id) values(:'business_id',:'staff_id',:'service_id',:'location_id');
select isnt((booking_api.onboarding_readiness(:'business_id')->>'ready')::boolean,true,'missing schedule prevents activation');

insert into booking_api.location_hours(business_id,location_id,weekday,opens_at,closes_at) values(:'business_id',:'location_id',1,'10:00','19:00');
insert into booking_api.staff_schedules(business_id,staff_id,location_id,weekday,starts_at,ends_at) values(:'business_id',:'staff_id',:'location_id',1,'10:00','19:00');
insert into booking_api.integration_accounts(name,client_id,client_secret_hash,business_id) values('Onboarding test','onboarding-test-account','none',:'business_id') returning id account_id \gset
insert into booking_api.marketplace_resource_mappings(business_id,resource_type,public_id,resource_id,integration_account_id) values(:'business_id','business','onboarding-test',:'business_id',:'account_id');

select is((booking_api.onboarding_readiness(:'business_id')->>'ready')::boolean,true,'complete minimum setup is ready');
select is((booking_api.activate_business_bookings('91000000-0000-4000-8000-000000000001',:'business_id')->>'bookingEnabled')::boolean,true,'authorized activation succeeds');

insert into booking_api.staff_members(business_id,display_name) values(:'business_id','Second Tech') returning id second_staff_id \gset
insert into booking_api.staff_location_assignments(business_id,staff_id,location_id) values(:'business_id',:'second_staff_id',:'location_id');
insert into booking_api.staff_services(business_id,staff_id,service_id,location_id) values(:'business_id',:'second_staff_id',:'service_id',:'location_id');
insert into booking_api.staff_schedules(business_id,staff_id,location_id,weekday,starts_at,ends_at) values(:'business_id',:'second_staff_id',:'location_id',1,'10:00','19:00');
select ((current_date + ((8 - extract(dow from current_date)::integer) % 7))::date + time '10:00') at time zone 'UTC' second_staff_start \gset
select booking_api.create_hold(:'account_id',:'business_id',:'location_id',:'staff_id',:'service_id',:'second_staff_start','onboarding-staff-one','onboarding-staff-one',300) staff_one_hold \gset
select ok((:'staff_one_hold'::jsonb->>'ok')::boolean,'first resource can hold the shared service time');
select ok(
  exists(select 1 from booking_api.get_availability(:'account_id',:'business_id',:'location_id',:'service_id',:'second_staff_start',:'second_staff_start'::timestamptz + interval '30 minutes',:'second_staff_id') where starts_at=:'second_staff_start'::timestamptz),
  'second resource remains independently available at the same time'
);

select * from finish();
rollback;
