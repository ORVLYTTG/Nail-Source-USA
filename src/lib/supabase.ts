import { createClient } from '@supabase/supabase-js';

const configuredUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const configuredAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(
  configuredUrl &&
  configuredAnonKey &&
  !configuredUrl.includes('your-supabase-url') &&
  configuredAnonKey !== 'your-supabase-anon-key'
);

export const isLocalDemoMode = import.meta.env.DEV && !isSupabaseConfigured;

const supabaseUrl = configuredUrl || 'https://your-supabase-url.supabase.co';
const supabaseAnonKey = configuredAnonKey || 'your-supabase-anon-key';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
export default supabase;
