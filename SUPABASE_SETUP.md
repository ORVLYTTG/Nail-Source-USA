# Supabase Setup Guide - Nails Source USA

To host the backend databases and RLS rules, set up the project on Supabase:

1. **Create Supabase Project**
   - Go to [Supabase Console](https://supabase.com) and click **New Project**.

2. **Execute Database Migrations**
   - Navigate to **SQL Editor** in the Supabase Sidebar.
   - Copy the SQL migrations content from [202608080001_marketplace_foundation.sql](file:///Users/nineel/Documents/antigravity/brave-bohr/supabase/migrations/202608080001_marketplace_foundation.sql) and click **Run**. This establishes:
     - Relational tables with foreign key restrictions.
     - Row Level Security (RLS) policies guaranteeing data owner separation.

3. **Configure Local Environment variables**
   - Add your Supabase project keys in a `.env` file at the root:
     ```env
     VITE_SUPABASE_URL=https://<your-project-id>.supabase.co
     VITE_SUPABASE_ANON_KEY=<your-anonymous-key>
     ```
