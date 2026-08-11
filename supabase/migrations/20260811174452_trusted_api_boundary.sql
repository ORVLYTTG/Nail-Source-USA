-- Trusted API infrastructure only. Booking state remains authoritative in the
-- existing reservation, hold, and booking tables/functions.

create table booking_api.marketplace_resource_mappings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  resource_type text not null check (resource_type in ('business', 'location', 'staff', 'service')),
  public_id text not null check (length(btrim(public_id)) between 1 and 200),
  resource_id uuid not null,
  integration_account_id uuid references booking_api.integration_accounts(id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (resource_type, public_id),
  unique (business_id, resource_type, resource_id),
  check (
    (resource_type = 'business' and resource_id = business_id and integration_account_id is not null)
    or (resource_type <> 'business' and integration_account_id is null)
  )
);

create index booking_api_marketplace_mapping_business_idx
  on booking_api.marketplace_resource_mappings (business_id, resource_type)
  where active;
create index booking_api_marketplace_mapping_account_idx
  on booking_api.marketplace_resource_mappings (integration_account_id)
  where integration_account_id is not null;

create table booking_api.service_assertion_replays (
  jti text primary key check (length(btrim(jti)) between 16 and 200),
  issuer text not null,
  subject text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz not null default now()
);

create index booking_api_assertion_replays_expiry_idx
  on booking_api.service_assertion_replays (expires_at);

create table booking_api.outbox_delivery_attempts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references booking_api.integration_outbox(event_id) on delete cascade,
  endpoint_key text not null,
  attempt_number integer not null check (attempt_number > 0),
  attempted_at timestamptz not null default now(),
  response_status integer,
  error_code text,
  unique (event_id, endpoint_key, attempt_number)
);

create index booking_api_outbox_attempt_event_idx
  on booking_api.outbox_delivery_attempts (event_id, attempted_at desc);

alter table booking_api.marketplace_resource_mappings enable row level security;
alter table booking_api.service_assertion_replays enable row level security;
alter table booking_api.outbox_delivery_attempts enable row level security;

revoke all on booking_api.marketplace_resource_mappings from public, anon, authenticated;
revoke all on booking_api.service_assertion_replays from public, anon, authenticated;
revoke all on booking_api.outbox_delivery_attempts from public, anon, authenticated;

grant all on booking_api.marketplace_resource_mappings to service_role;
grant all on booking_api.service_assertion_replays to service_role;
grant all on booking_api.outbox_delivery_attempts to service_role;

comment on table booking_api.marketplace_resource_mappings is
  'Trusted adapter mapping only. Maps public prototype identifiers to existing authoritative UUIDs; never stores booking truth.';
comment on table booking_api.service_assertion_replays is
  'Consumed short-lived service JWT IDs. A duplicate primary key is a replay and must be rejected.';
