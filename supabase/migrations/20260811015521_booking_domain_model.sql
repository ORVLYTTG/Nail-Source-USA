-- Authoritative business hierarchy, human authorization, staff, catalog
-- eligibility, and structured scheduling constraints.

create table booking_api.locations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  name text not null,
  timezone text not null,
  status text not null default 'active' check (status in ('active', 'inactive')),
  address_line1 text,
  address_line2 text,
  city text,
  region text,
  postal_code text,
  country_code text not null default 'US' check (char_length(country_code) = 2),
  booking_interval_minutes integer not null default 15 check (booking_interval_minutes between 5 and 240),
  minimum_notice_minutes integer not null default 0 check (minimum_notice_minutes >= 0),
  maximum_advance_days integer not null default 90 check (maximum_advance_days between 1 and 730),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, name)
);

create table booking_api.business_memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'manager', 'staff')),
  status text not null default 'active' check (status in ('invited', 'active', 'suspended', 'revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, user_id)
);

create table booking_api.staff_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  external_ref text,
  display_name text not null,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, external_ref)
);

create unique index booking_api_staff_members_business_user_uidx
  on booking_api.staff_members (business_id, user_id)
  where user_id is not null;

create table booking_api.staff_location_assignments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  staff_id uuid not null references booking_api.staff_members(id) on delete cascade,
  location_id uuid not null references booking_api.locations(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_id, location_id)
);

create table booking_api.service_prices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  service_id uuid not null references booking_api.services(id) on delete cascade,
  location_id uuid references booking_api.locations(id) on delete cascade,
  staff_id uuid references booking_api.staff_members(id) on delete cascade,
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'USD' check (char_length(currency) = 3),
  effective_range tstzrange not null default tstzrange(now(), null, '[)'),
  created_at timestamptz not null default now(),
  check (not isempty(effective_range))
);

create table booking_api.staff_services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  staff_id uuid not null references booking_api.staff_members(id) on delete cascade,
  service_id uuid not null references booking_api.services(id) on delete cascade,
  location_id uuid references booking_api.locations(id) on delete cascade,
  active boolean not null default true,
  duration_override_minutes integer check (duration_override_minutes > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index booking_api_staff_services_scope_uidx
  on booking_api.staff_services (staff_id, service_id, location_id) nulls not distinct;

create table booking_api.location_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  location_id uuid not null references booking_api.locations(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens_at time,
  closes_at time,
  is_closed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((is_closed and opens_at is null and closes_at is null)
      or (not is_closed and opens_at is not null and closes_at is not null and closes_at > opens_at)),
  unique (location_id, weekday)
);

create table booking_api.staff_schedules (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  staff_id uuid not null references booking_api.staff_members(id) on delete cascade,
  location_id uuid not null references booking_api.locations(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  effective_dates daterange not null default daterange(current_date, null, '[)'),
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (not isempty(effective_dates))
);

create table booking_api.schedule_exceptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  staff_id uuid not null references booking_api.staff_members(id) on delete cascade,
  location_id uuid not null references booking_api.locations(id) on delete cascade,
  time_range tstzrange not null,
  available boolean not null default false,
  reason text,
  created_at timestamptz not null default now(),
  check (not isempty(time_range))
);

create table booking_api.blackouts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  location_id uuid references booking_api.locations(id) on delete cascade,
  staff_id uuid references booking_api.staff_members(id) on delete cascade,
  time_range tstzrange not null,
  reason text,
  created_at timestamptz not null default now(),
  check (location_id is not null or staff_id is not null),
  check (not isempty(time_range))
);

-- Every foreign key used for joins, tenant filtering, or cascades is indexed.
create index booking_api_locations_business_id_idx on booking_api.locations (business_id);
create index booking_api_memberships_business_id_idx on booking_api.business_memberships (business_id);
create index booking_api_memberships_user_id_idx on booking_api.business_memberships (user_id);
create index booking_api_staff_business_id_idx on booking_api.staff_members (business_id);
create index booking_api_staff_user_id_idx on booking_api.staff_members (user_id) where user_id is not null;
create index booking_api_staff_locations_business_id_idx on booking_api.staff_location_assignments (business_id);
create index booking_api_staff_locations_location_id_idx on booking_api.staff_location_assignments (location_id);
create index booking_api_prices_business_id_idx on booking_api.service_prices (business_id);
create index booking_api_prices_service_id_idx on booking_api.service_prices (service_id);
create index booking_api_prices_location_id_idx on booking_api.service_prices (location_id) where location_id is not null;
create index booking_api_prices_staff_id_idx on booking_api.service_prices (staff_id) where staff_id is not null;
create index booking_api_prices_effective_gist_idx on booking_api.service_prices using gist (effective_range);
create index booking_api_staff_services_business_id_idx on booking_api.staff_services (business_id);
create index booking_api_staff_services_service_id_idx on booking_api.staff_services (service_id);
create index booking_api_staff_services_location_id_idx on booking_api.staff_services (location_id) where location_id is not null;
create index booking_api_location_hours_business_id_idx on booking_api.location_hours (business_id);
create index booking_api_staff_schedules_business_id_idx on booking_api.staff_schedules (business_id);
create index booking_api_staff_schedules_staff_location_idx on booking_api.staff_schedules (staff_id, location_id, weekday) where status = 'active';
create index booking_api_schedule_exceptions_business_id_idx on booking_api.schedule_exceptions (business_id);
create index booking_api_schedule_exceptions_staff_id_idx on booking_api.schedule_exceptions (staff_id);
create index booking_api_schedule_exceptions_location_id_idx on booking_api.schedule_exceptions (location_id);
create index booking_api_schedule_exceptions_range_gist_idx on booking_api.schedule_exceptions using gist (time_range);
create index booking_api_blackouts_business_id_idx on booking_api.blackouts (business_id);
create index booking_api_blackouts_location_id_idx on booking_api.blackouts (location_id) where location_id is not null;
create index booking_api_blackouts_staff_id_idx on booking_api.blackouts (staff_id) where staff_id is not null;
create index booking_api_blackouts_range_gist_idx on booking_api.blackouts using gist (time_range);

-- Private-schema defense in depth. Privileged functions, rather than direct
-- browser access, are the authoritative mutation boundary.
alter table booking_api.locations enable row level security;
alter table booking_api.business_memberships enable row level security;
alter table booking_api.staff_members enable row level security;
alter table booking_api.staff_location_assignments enable row level security;
alter table booking_api.service_prices enable row level security;
alter table booking_api.staff_services enable row level security;
alter table booking_api.location_hours enable row level security;
alter table booking_api.staff_schedules enable row level security;
alter table booking_api.schedule_exceptions enable row level security;
alter table booking_api.blackouts enable row level security;

revoke all on all tables in schema booking_api from public, anon, authenticated;

create or replace function booking_api.has_business_role(
  p_business_id uuid,
  p_roles text[] default array['owner', 'admin', 'manager', 'staff']
)
returns boolean
language sql
stable
security definer
set search_path = booking_api, auth, pg_catalog
as $$
  select exists (
    select 1
      from booking_api.business_memberships m
     where m.business_id = p_business_id
       and m.user_id = auth.uid()
       and m.status = 'active'
       and m.role = any (p_roles)
  );
$$;

revoke all on function booking_api.has_business_role(uuid, text[]) from public, anon, authenticated;
grant execute on function booking_api.has_business_role(uuid, text[]) to service_role;

comment on table booking_api.availability_slots is
  'Deprecated compatibility projection. Not authoritative for availability or concurrency after the reservation-ledger migrations.';
