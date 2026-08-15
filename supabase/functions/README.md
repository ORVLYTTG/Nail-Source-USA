# Nail Source trusted booking API

Git is the canonical source for the booking Edge Functions:

- `booking-api-health`: authenticated, read-only version response. Remote v1 was bootstrapped before this repository
  source was added.
- `marketplace-booking-api`: Supabase user JWT plus active business membership and an explicit role matrix.
- `mark-lee-booking-api`: short-lived asymmetric service JWTs; never accepts human JWTs or caller-selected account IDs.
- `outbox-worker`: authenticated internal worker that signs minimal Mark & Lee webhook events.

Kim's booking adapter uses the same frozen v1 booking contract and authoritative
database implementation:

- `kims-booking-api`: short-lived asymmetric service JWTs scoped to
  `kim-nails-stonecrest`; it uses Kim-specific issuer, audience, and public JWKS
  settings while preserving the shared replay and capability checks.

All database access uses the server-only `SUPABASE_DB_URL`. `booking_api` remains private and absent from the Data API.

## API v1

Send `POST` JSON to either booking endpoint:

```json
{
  "version": "v1",
  "operation": "getAvailability",
  "businessRef": "public-business-id",
  "locationRef": "public-location-id",
  "staffRef": "public-staff-id",
  "serviceRef": "public-service-id",
  "from": "2026-09-01T13:00:00Z",
  "to": "2026-09-01T21:00:00Z"
}
```

Operations match the frozen Mark & Lee adapter semantics: `getBusiness`, `listLocations`, `listServices`,
`getServicePricing`, `getAvailability`, `getBooking`, `createHold`, `releaseHold`, `createBooking`, `rescheduleBooking`,
and `cancelBooking`.

Every response has `{ ok, data | error, correlationId }` and returns `X-Correlation-Id`. A valid caller correlation ID
is preserved; otherwise one is generated. Mutations require `Idempotency-Key` and delegate replay/fingerprint behavior
to the authoritative PostgreSQL implementation.

## Trusted ID mapping

`booking_api.marketplace_resource_mappings` maps public prototype references to existing authoritative
business/location/staff/service UUIDs. Each business mapping also selects its server-owned marketplace integration
account, allowing multiple businesses without a browser-selected account. The adapter validates every mapping and its
business relationship. It stores no scheduling or booking truth. Hold and booking UUIDs are opaque references and are
additionally constrained to the resolved business and integration account.

## Marketplace authorization

The platform and handler validate the Supabase user token. The handler then resolves
`auth.users.id -> business_memberships -> integration_accounts`. Browser-supplied user, membership, role, account, or
authoritative UUID claims are ignored.

Owners, admins, and managers may use all v1 operations. Staff may read context/catalog/availability/bookings and
create/release holds or create bookings; staff cannot reschedule or cancel through this administration boundary.

## Mark & Lee assertions

Send a compact JWT in `Authorization: Bearer <assertion>`. Supported algorithms are `ES256` and `RS256`. Required
claims:

- `iss`, `aud`, `sub`, unique `jti`, `iat`, optional `nbf`, and `exp`;
- maximum lifetime of five minutes;
- `capabilities` array;
- `business_refs` array.

The public JWKS is stored in `MARK_LEE_ASSERTION_JWKS`. Nail Source derives the integration account from `sub`; the
request cannot select one. Each accepted `jti` is inserted into `service_assertion_replays`; a duplicate is rejected.
Rotate keys by publishing old and new public keys together, minting with the new `kid`, waiting for the five-minute
maximum lifetime, then removing the old public key. Never store Mark & Lee private keys here.

## Outbox and webhooks

The worker claims due rows with `FOR UPDATE SKIP LOCKED`, emits stable `event_id` values, records each delivery attempt,
and applies capped exponential backoff. Receivers deduplicate on `event_id`.

Webhook bodies contain only schema/event/business/aggregate references, timestamps, correlation IDs, and allowlisted
operational fields. Customer names, email, phone, notes, and payment data are removed. Requests include timestamp, key
ID, event ID, and HMAC-SHA256 signature headers. `MARK_LEE_WEBHOOK_KEYS` contains an active key ID plus overlapping keys
for rotation.

Do not configure `MARK_LEE_WEBHOOK_URL` until the receiving endpoint is ready.

## Runtime secrets

- `MARK_LEE_ASSERTION_ISSUER`
- `MARK_LEE_ASSERTION_AUDIENCE`
- `MARK_LEE_ASSERTION_JWKS` (public keys only)
- `KIMS_ASSERTION_ISSUER`
- `KIMS_ASSERTION_AUDIENCE`
- `KIMS_ASSERTION_JWKS` (public keys only)
- `OUTBOX_WORKER_TOKEN`
- `MARK_LEE_WEBHOOK_URL` (deferred)
- `MARK_LEE_WEBHOOK_KEYS`
- `BOOKING_ALLOWED_ORIGIN`

Supabase supplies `SUPABASE_URL`, `SUPABASE_DB_URL`, and project keys to hosted functions. No secret belongs in a
`VITE_`, `PUBLIC_`, or `NEXT_PUBLIC_` variable.

## Verification and deployment

```sh
npm run check:functions
npm run test:functions

supabase functions deploy booking-api-health --project-ref snghxaujsaaqrecnkjjh
supabase functions deploy marketplace-booking-api --project-ref snghxaujsaaqrecnkjjh
supabase functions deploy mark-lee-booking-api --project-ref snghxaujsaaqrecnkjjh --no-verify-jwt
supabase functions deploy kims-booking-api --project-ref snghxaujsaaqrecnkjjh --no-verify-jwt
supabase functions deploy outbox-worker --project-ref snghxaujsaaqrecnkjjh --no-verify-jwt
```

`booking-api-health` and `marketplace-booking-api` retain gateway JWT verification. The service and worker endpoints
disable the gateway JWT check only because they perform their own explicit assertion/token authentication.
