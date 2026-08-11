# Architecture Blueprint - Nails Source USA

## Data Flow
```mermaid
graph TD
  UI[React View Components] -->|Service Abstraction| Services[src/services/*]
  Services -->|Read/Write Session| SupabaseClient[src/lib/supabase.ts]
  SupabaseClient -->|Authenticated Request| SupabaseDB[Supabase Postgres Instance]
  SupabaseClient -.->|Connection Failure Fallback| MockDB[src/db/mockDb.ts Local Storage]
```

## Security & Row Level Security (RLS)
The Postgres schema configures strict RLS isolation models:
- **Profiles**: Viewable by anyone; updates permitted only if authenticated UID matches the profile primary key.
- **Bookings**: Customers can select and create bookings under their own ID. Technicians can view and change confirmation status of bookings assigned to their `professional_id`.
- **Review Verification**: Database checks that reviews are linked only to valid customer booking records where state is set to `COMPLETED`.
