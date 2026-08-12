-- Restored verbatim from the already-applied production migration record.
-- Provision only Kim Nails tenant identity and a read-only service principal.
-- Hours, staff, services, pricing, and booking fixtures are intentionally absent.

alter table booking_api.locations add column if not exists phone text;

do $$
declare
  kim_business_id uuid;
  kim_location_id uuid;
  kim_account_id uuid;
begin
  insert into booking_api.businesses (slug, name, timezone, active)
  values ('kim-nails-stonecrest', 'Kim Nails', 'America/New_York', true)
  on conflict (slug) do update
    set name = excluded.name,
        timezone = excluded.timezone,
        active = true,
        updated_at = now()
  returning id into kim_business_id;

  insert into booking_api.locations (
    business_id, name, timezone, status, address_line1, city, region,
    postal_code, country_code, phone
  )
  values (
    kim_business_id, 'Stonecrest', 'America/New_York', 'active',
    '8200 Mall Pkwy B185', 'Stonecrest', 'GA', '30038', 'US', '+16785260596'
  )
  on conflict (business_id, name) do update
    set timezone = excluded.timezone,
        status = 'active',
        address_line1 = excluded.address_line1,
        city = excluded.city,
        region = excluded.region,
        postal_code = excluded.postal_code,
        country_code = excluded.country_code,
        phone = excluded.phone,
        updated_at = now()
  returning id into kim_location_id;

  insert into booking_api.integration_accounts (
    name, client_id, client_secret_hash, business_id, capabilities, active
  )
  values (
    'Kim Nails BFF', 'kims-nails-bff', 'asymmetric-assertion-only', kim_business_id,
    array['businesses:read', 'services:read', 'availability:read', 'bookings:read'], true
  )
  on conflict (client_id) do update
    set name = excluded.name,
        business_id = excluded.business_id,
        capabilities = excluded.capabilities,
        active = true
  returning id into kim_account_id;

  insert into booking_api.marketplace_resource_mappings (
    business_id, resource_type, public_id, resource_id, integration_account_id, active
  )
  values (
    kim_business_id, 'business', 'kim-nails-stonecrest', kim_business_id, kim_account_id, true
  )
  on conflict (resource_type, public_id) do update
    set business_id = excluded.business_id,
        resource_id = excluded.resource_id,
        integration_account_id = excluded.integration_account_id,
        active = true,
        updated_at = now();

  insert into booking_api.marketplace_resource_mappings (
    business_id, resource_type, public_id, resource_id, active
  )
  values (
    kim_business_id, 'location', 'kim-nails-stonecrest-mall-pkwy', kim_location_id, true
  )
  on conflict (resource_type, public_id) do update
    set business_id = excluded.business_id,
        resource_id = excluded.resource_id,
        active = true,
        updated_at = now();
end
$$;
