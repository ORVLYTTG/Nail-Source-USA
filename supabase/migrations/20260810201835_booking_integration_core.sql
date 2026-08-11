create extension if not exists pgcrypto;

create schema if not exists booking_api;

create table if not exists booking_api.businesses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  timezone text not null default 'America/New_York',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists booking_api.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  external_ref text,
  name text not null,
  description text,
  duration_minutes integer not null check (duration_minutes > 0),
  price_cents integer not null check (price_cents >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, external_ref)
);

create table if not exists booking_api.availability_slots (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  service_id uuid references booking_api.services(id) on delete cascade,
  professional_ref text not null default 'default',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'open' check (status in ('open','held','booked','blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (business_id, professional_ref, starts_at)
);

create table if not exists booking_api.booking_holds (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  slot_id uuid not null references booking_api.availability_slots(id) on delete cascade,
  service_id uuid not null references booking_api.services(id) on delete restrict,
  account_id uuid not null,
  idempotency_key text not null,
  status text not null default 'active' check (status in ('active','consumed','expired','released')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (account_id, idempotency_key)
);

create table if not exists booking_api.bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references booking_api.businesses(id) on delete cascade,
  service_id uuid not null references booking_api.services(id) on delete restrict,
  slot_id uuid references booking_api.availability_slots(id) on delete set null,
  account_id uuid not null,
  customer_ref text,
  status text not null default 'confirmed' check (status in ('confirmed','cancelled','completed','no_show')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'USD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz,
  check (ends_at > starts_at)
);

create table if not exists booking_api.idempotency_records (
  account_id uuid not null,
  idempotency_key text not null,
  operation text not null,
  response_status integer not null,
  response_body jsonb not null,
  created_at timestamptz not null default now(),
  primary key (account_id, idempotency_key, operation)
);

create table if not exists booking_api.integration_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  client_id text not null unique,
  client_secret_hash text not null,
  business_id uuid references booking_api.businesses(id) on delete set null,
  capabilities text[] not null default array['businesses:read','services:read','availability:read','holds:write','bookings:write','bookings:read'],
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists booking_api.access_tokens (
  token_hash text primary key,
  account_id uuid not null references booking_api.integration_accounts(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists booking_api_slots_lookup on booking_api.availability_slots (business_id, starts_at, status);
create index if not exists booking_api_holds_expiry on booking_api.booking_holds (expires_at, status);
create index if not exists booking_api_bookings_lookup on booking_api.bookings (business_id, starts_at, status);
create index if not exists booking_api_tokens_expiry on booking_api.access_tokens (expires_at);

revoke all on schema booking_api from anon, authenticated;
revoke all on all tables in schema booking_api from anon, authenticated;

grant usage on schema booking_api to service_role;
grant all on all tables in schema booking_api to service_role;
