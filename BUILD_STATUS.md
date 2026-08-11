# Build Status — Nail Source USA

Updated August 11, 2026.

## Working locally

- React 19, TypeScript, Vite, Tailwind CSS, and Oxlint.
- Marketplace discovery, detail views, booking flow, dashboards, and development role switcher.
- Explicit development-only local persistence when Supabase is not configured.
- Future-date enforcement and calculated demo availability that excludes active bookings.
- Safe local cancellation that preserves other users' bookings.
- Production builds and lint checks pass without warnings.

## Authoritative booking database

- Private `booking_api` schema with business, location, staff, service, schedule, and integration-account domains.
- Exclusion-protected reservation ledger for holds and bookings.
- Server-authoritative duration and pricing.
- Idempotent create, reschedule, release, and cancel functions.
- Availability calculation, audit log, outbox, pgTAP coverage, and concurrent race harness.
- Browser roles cannot execute privileged booking functions; only `service_role` is granted access.

## Trusted API boundary

- Repository parity for authenticated remote `booking-api-health` v1.
- Versioned marketplace and Mark & Lee booking APIs with separate authorization paths.
- Trusted public-reference mapping, explicit marketplace role matrix, integration capabilities, correlation, and database idempotency propagation.
- Short-lived asymmetric Mark & Lee JWTs with durable `jti` replay protection and documented key rotation.
- Outbox worker source with minimal signed webhook envelopes, delivery attempts, dedupe IDs, and retry/backoff.
- Configured frontend live availability/hold/create/cancel path with no configured-mode local success fallback.
- Protected-`master` GitHub Actions workflow for checks, migration-state inspection, and approved function deployment.

## Remaining production work

1. Review and apply the trusted API infrastructure migration to the intended project.
2. Provision integration accounts, marketplace resource mappings, Edge Function secrets, and allowed origin without onboarding Kim's Nails.
3. Deploy and live-verify the marketplace function before enabling production frontend references.
4. Configure the Mark & Lee webhook URL only after its receiver is ready, then schedule the worker securely.
5. Run the Docker-dependent pgTAP/race suites and add a browser end-to-end booking scenario.
6. Populate real marketplace read models with reviewed RLS, then integrate maps and payments.

Live mode now fails visibly when the backend is unavailable; it does not report a local simulation as a successful remote booking.
