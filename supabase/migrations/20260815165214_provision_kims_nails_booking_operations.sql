-- Prepare Kim Nails' integration account for the generic booking lifecycle.
--
-- This migration intentionally does not invent staff, staff/service eligibility,
-- location hours, or staff schedules. Those are authoritative business facts and
-- must be supplied through verified onboarding before availability can exist.
do $$
declare
  v_business_id uuid;
  v_account_id uuid;
begin
  select b.id into v_business_id
    from booking_api.businesses b
   where b.slug = 'kim-nails-stonecrest' and b.active;
  if v_business_id is null then
    raise exception 'Kim Nails tenant is missing';
  end if;

  select a.id into v_account_id
    from booking_api.integration_accounts a
   where a.business_id = v_business_id
     and a.client_id = 'kims-nails-bff';
  if v_account_id is null then
    raise exception 'Kim Nails integration account is missing';
  end if;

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
