-- Restrict the platform RLS event-trigger function when present without
-- disabling its event trigger. Fresh local databases do not define it.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;

-- Future public objects must be exposed deliberately by a reviewed migration.
-- Scope these changes to public so Supabase-owned system schemas are unaffected.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

-- supabase_admin is platform-managed and cannot be altered by the migration
-- role. Application migrations run as postgres, whose defaults are restricted
-- above; future application exposure must use explicit grants.

-- Add covering indexes for every verified unindexed booking_api foreign key.
create index if not exists booking_api_access_tokens_account_id_idx
  on booking_api.access_tokens (account_id);
create index if not exists booking_api_availability_slots_service_id_idx
  on booking_api.availability_slots (service_id);
create index if not exists booking_api_booking_holds_business_id_idx
  on booking_api.booking_holds (business_id);
create index if not exists booking_api_booking_holds_service_id_idx
  on booking_api.booking_holds (service_id);
create index if not exists booking_api_booking_holds_slot_id_idx
  on booking_api.booking_holds (slot_id);
create index if not exists booking_api_bookings_service_id_idx
  on booking_api.bookings (service_id);
create index if not exists booking_api_bookings_slot_id_idx
  on booking_api.bookings (slot_id);
create index if not exists booking_api_integration_accounts_business_id_idx
  on booking_api.integration_accounts (business_id);
