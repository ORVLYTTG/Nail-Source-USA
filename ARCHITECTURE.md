# Nail Source USA architecture

## Authority boundary

Nail Source owns business, location, staff, catalog, schedule, reservation, and booking state. The authoritative tables and privileged functions live in the private `booking_api` schema. Browser roles (`anon` and `authenticated`) have no direct schema or table access. Human sessions and service integration accounts remain separate authorization concepts.

The Vite application retains a development-only local-storage fallback only when Supabase is explicitly unconfigured. Configured live availability, hold, booking, and cancellation calls go through `marketplace-booking-api`; failures never become local success.

## Trusted API boundary

`booking-api-health`, `marketplace-booking-api`, `mark-lee-booking-api`, and `outbox-worker` are separate deployable functions. Marketplace requests use a validated Supabase user plus an active business membership and explicit role matrix. Mark & Lee requests use a five-minute asymmetric JWT with issuer, audience, subject, unique `jti`, capability, and business-scope claims. Consumed `jti` values are durable replay records.

`marketplace_resource_mappings` maps prototype/public identifiers to existing authoritative UUIDs. Each mapping is business-scoped and revalidated against its authoritative table. It contains no duplicate booking, pricing, availability, or scheduling truth.

## Business hierarchy and authorization

```text
business
├── locations
├── business_memberships (owner/admin/manager/staff)
├── staff_members
│   ├── staff_location_assignments
│   ├── staff_services
│   └── staff_schedules / schedule_exceptions
├── services
│   └── service_prices (location/staff/effective-range overrides)
└── location_hours / blackouts
```

Authentication only identifies a user. `business_memberships` supplies business-scoped authority. The internal `has_business_role` helper is compatible with future human API wrappers and MFA/AAL2 gates. Service mutations instead validate an active `integration_account`, its exact business assignment, and the required capability.

## Scheduling and calculated availability

Availability is calculated from:

- location timezone, structured weekly hours, notice, advance-window, and interval rules;
- active staff/location assignment and staff/service eligibility;
- recurring staff schedules plus available/unavailable exceptions;
- location or staff blackouts;
- authoritative service duration or staff-specific duration override;
- live reservations, including unexpired holds and bookings.

Candidates are normalized `timestamptz` intervals. No future slot generation is required. The old `availability_slots` table is retained only as a deprecated compatibility surface and is not used by new lifecycle functions.

## Reservation ledger and concurrency

`booking_api.reservations` is the single concurrency authority for both `HOLD` and `BOOKING` records. Each live row has a half-open `tstzrange` (`[start,end)`) and an exclusive staff resource.

The `booking_api_reservations_no_staff_overlap` GiST exclusion constraint combines business/staff equality from `btree_gist` with range overlap. PostgreSQL therefore rejects overlapping active holds and bookings at the database level, including concurrent requests that both passed an earlier availability calculation.

Expired holds are filtered immediately by availability and are transitioned to `EXPIRED` by every authoritative hold/reschedule operation through `expire_holds`. Cleanup does not need to run before an expired hold stops being logically available.

## Lifecycle operations

- `create_hold`: validates service account scope, staff/location/service eligibility, schedule constraints, authoritative duration, booking window, and overlap; creates an expiring reservation.
- `release_hold`: idempotently releases an active hold.
- `create_booking`: locks and validates the hold, derives current price and duration, inserts the booking, and converts the same reservation row from `HOLD` to `BOOKING` atomically.
- `reschedule_booking`: locks booking then reservation in consistent order, validates the new range, moves the existing reservation under the exclusion constraint, and updates booking history fields in one transaction.
- `cancel_booking`: preserves booking fields, marks the booking cancelled, releases its reservation, audits the transition, and emits an event.

Legacy slot-based function signatures remain present for inspection/rollback compatibility, but `service_role` execution is revoked after the replacement operations are installed.

## Idempotency, audit, and outbox

Every new mutation claims an idempotency record scoped by service account, business, operation, and key. A SHA-256 request fingerprint rejects key reuse with different inputs. Completed retries return the stored response.

Correlation IDs flow through reservations, bookings, idempotency records, append-only audit entries, and transactional outbox events. Audit/outbox payloads contain opaque identifiers and scheduling metadata, not customer PII.

The outbox supports service, pricing, availability, and booking lifecycle event names. The worker claims due rows without duplicate workers, emits a stable event ID, signs minimal PII-free envelopes with a rotating HMAC key ID, records attempts, and uses capped exponential backoff. The receiver URL remains intentionally unset until Mark & Lee is ready.

## Deployment authority

Git is the canonical function source. Pull requests run browser and Edge Function checks. Pushes to protected `main` may deploy through the GitHub `production` environment after checks and an exact local/remote migration-version parity gate. The workflow never runs an automatic production `db push`; schema promotion remains reviewed and controlled.

## Verification

`supabase/tests/booking_core.sql` provides rollback-isolated pgTAP lifecycle coverage. `scripts/test-booking-race.sh` runs two linked database clients against one deterministic fixture and succeeds only when exactly one client acquires an overlapping range. Its cleanup trap removes operational rows and retires the test tenant while preserving immutable audit history.
