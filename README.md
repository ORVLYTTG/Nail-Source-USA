# Nail Source USA

Nail Source USA is a React marketplace prototype for discovering nail professionals, salons, and suppliers and for exercising customer and operator booking workflows.

## Current operating modes

- **Local demo:** when Supabase environment variables are absent during `npm run dev`, marketplace data and bookings use the browser's local storage. Demo availability is calculated from local bookings, and cancelled bookings release their time.
- **Configured backend:** when both Supabase variables are present, backend failures are shown to the user. The application never converts a failed live booking into a local-only success.

The authoritative PostgreSQL booking engine is in the private `booking_api` schema. It provides holds, idempotent booking creation, cancellation, availability calculation, exclusion-based double-booking protection, audit logging, and an outbox. Its functions are intentionally restricted to `service_role`.

The trusted server boundary now lives under `supabase/functions`. Authenticated marketplace calls use `marketplace-booking-api`; Mark & Lee uses a separate asymmetric service-assertion endpoint. The browser sends only public marketplace references, and the server maps them to private `booking_api` UUIDs. Never put a Supabase service-role or secret key in this Vite application.

## Development

Requirements: Node.js, npm, and optionally the Supabase CLI and Docker for database work.

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env` only when connecting a Supabase project:

```dotenv
VITE_SUPABASE_URL=https://PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
VITE_NAIL_SOURCE_BUSINESS_REF=YOUR_PUBLIC_BUSINESS_REFERENCE
VITE_NAIL_SOURCE_LOCATION_REF=YOUR_DEFAULT_PUBLIC_LOCATION_REFERENCE
```

Do not add service-role or secret keys to any `VITE_` variable; Vite exposes them to the browser.

## Validation

```bash
npm run lint
npm run build
npm run check:functions
npm run test:functions
```

The database tests target the linked Supabase database and perform transaction-scoped fixture writes:

```bash
npm run test:db
npm run test:race
```

Review the linked project before running them. The race script creates and cleans up a deterministic test fixture.

## Repository map

- `src/components` — reusable UI and booking flow
- `src/services` — marketplace and authentication boundaries
- `src/db` — local demo persistence and seed data
- `supabase/migrations` — authoritative booking schema and functions
- `supabase/tests` — pgTAP behavior and concurrency tests
- `supabase/functions` — versioned trusted API, health boundary, and outbox worker
- `.github/workflows/deploy-supabase.yml` — protected-branch verification and function deployment
- `ARCHITECTURE.md` — domain design
- `SUPABASE_SETUP.md` — linked-project setup
- `BUILD_STATUS.md` — current completion and remaining work

## GitHub to Supabase

A push alone does not synchronize Supabase. The deployment workflow runs checks on pull requests and deploys approved functions only from `main` through the protected `production` environment. A hard migration-parity gate blocks function deployment whenever local and remote migration versions differ; it never applies migrations. Configure GitHub secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`. Runtime API/assertion/webhook secrets remain Supabase Edge Function secrets and are not copied into browser or repository configuration.
