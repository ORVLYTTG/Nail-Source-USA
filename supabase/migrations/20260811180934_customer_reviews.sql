-- Verified customer reviews live beside the authoritative booking core. The
-- browser never receives direct access to this schema; the authenticated Edge
-- Function proves booking ownership and completion before inserting.

create table booking_api.customer_reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references booking_api.bookings(id) on delete restrict,
  business_id uuid not null references booking_api.businesses(id) on delete restrict,
  location_id uuid references booking_api.locations(id) on delete restrict,
  staff_id uuid references booking_api.staff_members(id) on delete restrict,
  customer_id uuid not null references auth.users(id) on delete restrict,
  experience_rating smallint not null check (experience_rating between 1 and 5),
  shop_rating smallint not null check (shop_rating between 1 and 5),
  comment text not null default '' check (length(comment) <= 2000),
  moderation_status text not null default 'published'
    check (moderation_status in ('published', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index booking_api_customer_reviews_business_idx
  on booking_api.customer_reviews (business_id, created_at desc)
  where moderation_status = 'published';
create index booking_api_customer_reviews_customer_idx
  on booking_api.customer_reviews (customer_id, created_at desc);

alter table booking_api.customer_reviews enable row level security;
revoke all on booking_api.customer_reviews from public, anon, authenticated;
grant all on booking_api.customer_reviews to service_role;

comment on table booking_api.customer_reviews is
  'Verified customer feedback. Inserts are accepted only through the authenticated review boundary for a completed booking owned by the caller.';
