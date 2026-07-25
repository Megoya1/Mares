import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from '@/lib/env';

/**
 * Cookie-less anonymous client.
 *
 * Used by the public case-study route. Because it never touches `cookies()`,
 * pages built on it can be statically pre-rendered and cached at the edge —
 * which is what a shareable portfolio link needs.
 */
export function getSupabasePublic(): SupabaseClient<Database> | null {
  if (!isSupabaseConfigured) return null;

  return createClient<Database>(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { 'x-design-os-client': 'public' } },
  });
}

/** Public storage object URL — no signing needed for the covers bucket. */
export function publicStorageUrl(bucket: string, path: string | null | undefined): string | null {
  if (!path || !supabaseUrl) return null;
  if (path.startsWith('http')) return path;
  return `${supabaseUrl}/storage/v1/object/public/${bucket}/${path.replace(/^\/+/, '')}`;
}
