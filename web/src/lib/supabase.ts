import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error("VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set (see .env.example)");
}

// Uses the anon key only. RLS policies (see supabase/migrations/0001_init.sql)
// restrict this client to read-only on opportunities and insert-only on
// subscriptions, so it's safe to ship in the browser bundle.
export const supabase = createClient(url, anonKey);
