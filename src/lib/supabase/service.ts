import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only client with the service role (bypasses RLS). Used exclusively by the payment
 * webhook and the daily billing job, which call RPCs granted only to service_role.
 * Returns null while SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) is not configured.
 */
export function createServiceRoleClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
