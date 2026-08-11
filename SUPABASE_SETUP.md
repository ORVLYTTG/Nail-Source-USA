# Supabase setup — Nail Source USA

## Link the intended project

Install the Supabase CLI, authenticate, and link this repository to the correct project:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase migration list --linked
```

Review the linked project before applying changes. Do not manually paste the quarantined migration from `supabase/legacy_migrations`; it creates a competing public booking model and has known authorization problems.

## Apply the authoritative schema

The ordered migrations in `supabase/migrations` create and secure the private `booking_api` domain:

```bash
supabase db push --linked --dry-run
supabase db push --linked
supabase migration list --linked
```

The privileged lifecycle functions are intentionally executable only by `service_role`. Never expose the service-role key in browser code or a `VITE_` environment variable.

## Configure the browser client

Create a local `.env` from `.env.example`:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
```

Add public mapping references used by the live booking client:

```dotenv
VITE_NAIL_SOURCE_BUSINESS_REF=public-business-reference
VITE_NAIL_SOURCE_LOCATION_REF=public-default-location-reference
```

These are non-secret identifiers. Configured live mode calls `marketplace-booking-api` and never silently reports a local booking as remote success.

## Trusted function secrets

Configure these with `supabase secrets set` or the Dashboard, never in Git:

- `MARK_LEE_ASSERTION_ISSUER`
- `MARK_LEE_ASSERTION_AUDIENCE`
- `MARK_LEE_ASSERTION_JWKS` (public verification keys)
- `OUTBOX_WORKER_TOKEN`
- `MARK_LEE_WEBHOOK_KEYS`
- `BOOKING_ALLOWED_ORIGIN`
- later, `MARK_LEE_WEBHOOK_URL`

Provision matching business-scoped integration accounts and `marketplace_resource_mappings` through a reviewed operator process. Do not onboard Kim's Nails or create production booking fixtures as part of this setup.

Deploy from the protected GitHub workflow or explicitly:

```bash
supabase functions deploy booking-api-health --project-ref snghxaujsaaqrecnkjjh
supabase functions deploy marketplace-booking-api --project-ref snghxaujsaaqrecnkjjh
supabase functions deploy mark-lee-booking-api --project-ref snghxaujsaaqrecnkjjh --no-verify-jwt
supabase functions deploy outbox-worker --project-ref snghxaujsaaqrecnkjjh --no-verify-jwt
```

The remote `booking-api-health` v1 was bootstrapped before its local source existed. The repository implementation is now canonical and intentionally returns only authenticated health/version state.

## Local database

With Docker running:

```bash
supabase start
supabase db reset
```

`supabase/seed.sql` is intentionally empty because demo records live in browser local storage and database tests create transaction-scoped fixtures.

## GitHub environment

Create a protected `production` environment and add repository/environment secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`. The workflow verifies migration state but does not run `db push`; production migrations remain a separate reviewed action.

## Verification

The following commands target the linked database and perform controlled test fixture writes:

```bash
npm run test:db
npm run test:race
```

Run them only after confirming the linked project. The lifecycle test rolls back its transaction; the race harness installs a deterministic fixture and removes it through its cleanup trap.
