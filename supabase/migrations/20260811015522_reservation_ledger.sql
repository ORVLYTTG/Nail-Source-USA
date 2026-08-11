-- One exclusion-protected ledger is authoritative for both temporary holds
-- and bookings. Existing slot tables remain only as a compatibility surface.

create extension if not exists btree_gist;

create table booking_api.reservations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  location_id uuid not null references booking_api.locations(id) on delete restrict,
  staff_id uuid not null references booking_api.staff_members(id) on delete restrict,
  service_id uuid not null references booking_api.services(id) on delete restrict,
  account_id uuid references booking_api.integration_accounts(id) on delete restrict,
  kind text not null check (kind in ('HOLD', 'BOOKING')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'CONVERTED', 'RELEASED', 'EXPIRED', 'CANCELLED')),
  time_range tstzrange not null,
  expires_at timestamptz,
  booking_id uuid,
  created_by_type text not null check (created_by_type in ('SERVICE', 'HUMAN', 'SYSTEM')),
  created_by_id uuid,
  correlation_id text not null,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not isempty(time_range)),
  check (lower_inc(time_range) and not upper_inc(time_range)),
  check ((kind = 'HOLD' and expires_at is not null) or (kind = 'BOOKING' and expires_at is null)),
  unique (account_id, idempotency_key)
);

alter table booking_api.reservations
  add constraint booking_api_reservations_no_staff_overlap
  exclude using gist (
    business_id with =,
    staff_id with =,
    time_range with &&
  ) where (status = 'ACTIVE');

alter table booking_api.bookings
  add column location_id uuid references booking_api.locations(id) on delete restrict,
  add column staff_id uuid references booking_api.staff_members(id) on delete restrict,
  add column reservation_id uuid references booking_api.reservations(id) on delete restrict,
  add column correlation_id text,
  add column idempotency_key text,
  add column reschedule_count integer not null default 0 check (reschedule_count >= 0);

create unique index booking_api_bookings_reservation_uidx
  on booking_api.bookings (reservation_id)
  where reservation_id is not null;

alter table booking_api.reservations
  add constraint booking_api_reservations_booking_id_fkey
  foreign key (booking_id) references booking_api.bookings(id) on delete restrict
  deferrable initially deferred;

alter table booking_api.booking_holds
  add column reservation_id uuid references booking_api.reservations(id) on delete restrict,
  add column correlation_id text;

alter table booking_api.bookings
  add constraint booking_api_bookings_account_id_fkey
  foreign key (account_id) references booking_api.integration_accounts(id) on delete restrict;

alter table booking_api.booking_holds
  add constraint booking_api_booking_holds_account_id_fkey
  foreign key (account_id) references booking_api.integration_accounts(id) on delete restrict;

alter table booking_api.idempotency_records
  add column business_id uuid references booking_api.businesses(id) on delete cascade,
  add column principal_type text not null default 'SERVICE' check (principal_type in ('SERVICE', 'HUMAN', 'SYSTEM')),
  add column principal_id uuid,
  add column request_fingerprint text,
  add column state text not null default 'COMPLETED' check (state in ('PROCESSING', 'COMPLETED', 'FAILED')),
  add column correlation_id text,
  add column expires_at timestamptz;

alter table booking_api.idempotency_records
  add constraint booking_api_idempotency_account_id_fkey
  foreign key (account_id) references booking_api.integration_accounts(id) on delete cascade;

create table booking_api.booking_audit_log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  actor_type text not null check (actor_type in ('SERVICE', 'HUMAN', 'SYSTEM')),
  actor_id uuid,
  operation text not null,
  aggregate_type text not null,
  aggregate_id uuid not null,
  correlation_id text not null,
  idempotency_key_hash text,
  outcome text not null check (outcome in ('SUCCEEDED', 'REJECTED', 'FAILED')),
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create table booking_api.integration_outbox (
  event_id uuid primary key default gen_random_uuid(),
  schema_version integer not null default 1 check (schema_version > 0),
  event_type text not null check (event_type in (
    'service.updated', 'pricing.updated', 'availability.changed',
    'booking.created', 'booking.rescheduled', 'booking.cancelled',
    'booking.completed', 'booking.no_show'
  )),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  aggregate_id uuid not null,
  occurred_at timestamptz not null default now(),
  correlation_id text not null,
  payload jsonb not null default '{}'::jsonb,
  delivery_status text not null default 'PENDING' check (delivery_status in ('PENDING', 'PROCESSING', 'DELIVERED', 'FAILED')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_attempt_at timestamptz,
  next_attempt_at timestamptz,
  delivered_at timestamptz,
  last_error text
);

create or replace function booking_api.prevent_audit_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception 'booking_audit_log is append-only' using errcode = '55000';
end;
$$;

create trigger booking_api_audit_append_only
before update or delete on booking_api.booking_audit_log
for each row execute function booking_api.prevent_audit_mutation();

-- Cover every new foreign key and the core availability/outbox access paths.
create index booking_api_reservations_business_id_idx on booking_api.reservations (business_id);
create index booking_api_reservations_location_id_idx on booking_api.reservations (location_id);
create index booking_api_reservations_staff_id_idx on booking_api.reservations (staff_id);
create index booking_api_reservations_service_id_idx on booking_api.reservations (service_id);
create index booking_api_reservations_account_id_idx on booking_api.reservations (account_id) where account_id is not null;
create index booking_api_reservations_booking_id_idx on booking_api.reservations (booking_id) where booking_id is not null;
create index booking_api_reservations_live_lookup_idx
  on booking_api.reservations (business_id, location_id, staff_id, status)
  where status = 'ACTIVE';
create index booking_api_reservations_hold_expiry_idx
  on booking_api.reservations (expires_at)
  where kind = 'HOLD' and status = 'ACTIVE';
create index booking_api_bookings_location_id_idx on booking_api.bookings (location_id) where location_id is not null;
create index booking_api_bookings_staff_id_idx on booking_api.bookings (staff_id) where staff_id is not null;
create index booking_api_booking_holds_reservation_id_idx on booking_api.booking_holds (reservation_id) where reservation_id is not null;
create index booking_api_idempotency_business_id_idx on booking_api.idempotency_records (business_id) where business_id is not null;
create index booking_api_idempotency_expiry_idx on booking_api.idempotency_records (expires_at) where expires_at is not null;
create index booking_api_audit_business_time_idx on booking_api.booking_audit_log (business_id, occurred_at desc);
create index booking_api_outbox_pending_idx on booking_api.integration_outbox (next_attempt_at, occurred_at)
  where delivery_status in ('PENDING', 'FAILED');

alter table booking_api.reservations enable row level security;
alter table booking_api.booking_audit_log enable row level security;
alter table booking_api.integration_outbox enable row level security;

revoke all on booking_api.reservations from public, anon, authenticated;
revoke all on booking_api.booking_audit_log from public, anon, authenticated;
revoke all on booking_api.integration_outbox from public, anon, authenticated;
revoke all on function booking_api.prevent_audit_mutation() from public, anon, authenticated;

comment on table booking_api.reservations is
  'Authoritative exclusion-protected ledger. Active holds and bookings compete for the same staff/time range.';
comment on table booking_api.availability_slots is
  'Deprecated compatibility projection only. New holds, bookings, and availability calculations use booking_api.reservations.';
