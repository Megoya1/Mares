import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { serverEnv, supabaseUrl } from '@/lib/env';

/**
 * Service-role client. Server-only, never imported from a client component.
 *
 * Needed for exactly one thing: writing the audit columns on `submissions`.
 * Those columns are revoked from `authenticated` in migration 0002 so a learner
 * cannot grade their own work, which means the audit endpoint has to write them
 * with elevated rights.
 *
 * Returns `null` when the key is absent, and every caller degrades gracefully —
 * a missing service-role key must never break submission itself.
 */
export function getSupabaseAdmin(): SupabaseClient<Database> | null {
  if (!supabaseUrl || !serverEnv.supabaseServiceRole) return null;

  return createClient<Database>(supabaseUrl, serverEnv.supabaseServiceRole, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'x-design-os-client': 'admin' } },
  });
}

/**
 * Client bound to a learner's access token. RLS still applies, so this reads
 * exactly what that learner is allowed to read — used to verify identity and to
 * download their own submission files.
 */
export function getSupabaseAsUser(accessToken: string): SupabaseClient<Database> | null {
  if (!supabaseUrl) return null;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
  if (!anonKey) return null;

  return createClient<Database>(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'x-design-os-client': 'audit',
      },
    },
  });
}
