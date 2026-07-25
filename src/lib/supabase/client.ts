'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from '@/lib/env';

export type TypedClient = SupabaseClient<Database>;

let cached: TypedClient | null = null;

/**
 * Browser Supabase client, or `null` when the project is unconfigured.
 *
 * Returning `null` instead of throwing is what lets the whole app run in demo
 * mode. Every call site must handle it — the data layer in `src/lib/data`
 * centralises that so components never see a null client.
 */
export function getSupabaseBrowser(): TypedClient | null {
  if (!isSupabaseConfigured) return null;
  if (cached) return cached;

  cached = createBrowserClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: {
      // The PWA can be resumed offline hours later; persist and auto-refresh.
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
    global: {
      headers: { 'x-design-os-client': 'pwa' },
    },
  });

  return cached;
}
