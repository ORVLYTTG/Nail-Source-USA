# Quarantined migrations

Files in this directory are preserved for historical and design reference only. They are not part of the active Supabase migration path.

`202608080001_marketplace_foundation.sql` was never applied to the authoritative Nail Source USA project. It was quarantined because it would create competing `public` business, service, and booking models alongside the existing remote `booking_api` schema. It also exposes private profile fields through a public SELECT policy, contains problematic role and signup RLS behavior, and permits browser-owned booking mutations with client-controlled commercial and scheduling fields.

Do not move or apply this migration without a replacement architecture and a separately reviewed data/security migration plan.
