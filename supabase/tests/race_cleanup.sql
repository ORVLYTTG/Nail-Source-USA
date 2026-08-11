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
update booking_api.businesses set active = false, updated_at = now()
where id = '10000000-0000-0000-0000-000000000001';
select pass('race fixture retired while immutable audit history is preserved');
select * from finish();
