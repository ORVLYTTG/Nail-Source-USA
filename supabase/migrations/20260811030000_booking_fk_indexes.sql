-- Cover foreign keys used by booking lifecycle and cleanup paths.

create index if not exists booking_api_bookings_account_id_idx
  on booking_api.bookings (account_id);

create index if not exists booking_api_integration_outbox_business_id_idx
  on booking_api.integration_outbox (business_id);

create index if not exists booking_api_staff_schedules_location_id_idx
  on booking_api.staff_schedules (location_id);
