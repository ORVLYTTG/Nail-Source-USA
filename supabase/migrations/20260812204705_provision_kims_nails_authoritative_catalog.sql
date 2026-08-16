-- Controlled Phase 2 catalog provisioning for the already-reviewed Kim Nails
-- Stonecrest tenant. This intentionally provisions no staff, hours, customers,
-- holds, bookings, or promotional pricing.
do $$
declare
  v_business_id uuid;
  v_location_id uuid;
  v_service record;
  v_service_id uuid;
  v_price_count integer;
begin
  select b.id
    into v_business_id
    from booking_api.businesses b
   where b.slug = 'kim-nails-stonecrest'
     and b.active;

  -- Tenant identity was provisioned separately in Phase 1. Local and preview
  -- databases without that production tenant intentionally treat this data
  -- migration as a no-op.
  if v_business_id is null then
    raise notice 'Kim Nails tenant is absent; skipping tenant catalog provisioning';
    return;
  end if;

  select l.id
    into v_location_id
    from booking_api.locations l
    join booking_api.marketplace_resource_mappings m
      on m.business_id = l.business_id
     and m.resource_type = 'location'
     and m.resource_id = l.id
     and m.active
   where l.business_id = v_business_id
     and l.status = 'active'
     and m.public_id = 'kim-nails-stonecrest-mall-pkwy';

  if v_location_id is null then
    raise exception 'Kim Nails Stonecrest location mapping is missing';
  end if;

  if not exists (
    select 1
      from booking_api.marketplace_resource_mappings m
     where m.business_id = v_business_id
       and m.resource_type = 'business'
       and m.resource_id = v_business_id
       and m.public_id = 'kim-nails-stonecrest'
       and m.active
  ) then
    raise exception 'Kim Nails business mapping is missing';
  end if;

  if not exists (
    select 1
      from booking_api.integration_accounts a
     where a.business_id = v_business_id
       and a.client_id = 'kims-nails-bff'
       and a.active
       and 'services:read' = any(a.capabilities)
       and not ('services:write' = any(a.capabilities))
  ) then
    raise exception 'Kim Nails BFF must remain services-read capable without services:write';
  end if;

  for v_service in
    select *
      from (values
        (
          'kim-nails-gel-manicure'::text,
          'Gel Manicure'::text,
          'Long-lasting shine with professional gel polish.'::text,
          60::integer,
          4500::integer
        ),
        (
          'kim-nails-deluxe-spa-pedicure'::text,
          'Deluxe Spa Pedicure'::text,
          'Scrub, mask, warm towel wrap, and extra massage time.'::text,
          70::integer,
          6000::integer
        )
      ) as reviewed(service_ref, name, description, duration_minutes, price_cents)
  loop
    insert into booking_api.services (
      business_id, external_ref, name, description, duration_minutes,
      price_cents, active, updated_at
    ) values (
      v_business_id, v_service.service_ref, v_service.name,
      v_service.description, v_service.duration_minutes,
      v_service.price_cents, true, now()
    )
    on conflict (business_id, external_ref) do update
      set name = excluded.name,
          description = excluded.description,
          duration_minutes = excluded.duration_minutes,
          price_cents = excluded.price_cents,
          active = true,
          updated_at = now()
    returning id into v_service_id;

    insert into booking_api.marketplace_resource_mappings (
      business_id, resource_type, public_id, resource_id, active
    ) values (
      v_business_id, 'service', v_service.service_ref, v_service_id, true
    )
    on conflict (business_id, resource_type, resource_id) do update
      set public_id = excluded.public_id,
          active = true,
          updated_at = now();

    select count(*)
      into v_price_count
      from booking_api.service_prices p
     where p.business_id = v_business_id
       and p.service_id = v_service_id
       and p.location_id = v_location_id
       and p.staff_id is null;

    if v_price_count > 1 then
      raise exception 'Kim Nails service % has ambiguous Stonecrest pricing', v_service.service_ref;
    elsif v_price_count = 1 then
      update booking_api.service_prices p
         set price_cents = v_service.price_cents,
             currency = 'USD',
             effective_range = tstzrange('2026-08-12 00:00:00-04'::timestamptz, null, '[)')
       where p.business_id = v_business_id
         and p.service_id = v_service_id
         and p.location_id = v_location_id
         and p.staff_id is null;
    else
      insert into booking_api.service_prices (
        business_id, service_id, location_id, staff_id, price_cents,
        currency, effective_range
      ) values (
        v_business_id, v_service_id, v_location_id, null,
        v_service.price_cents, 'USD',
        tstzrange('2026-08-12 00:00:00-04'::timestamptz, null, '[)')
      );
    end if;
  end loop;
end;
$$;
