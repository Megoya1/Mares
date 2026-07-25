import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from '@/lib/env';

/**
 * Server client for route handlers and server components.
 *
 * Only used on the server rendering paths that exist in `standalone` output
 * (the Gemini audit endpoints and the auth callback). The learner-facing app is
 * client-rendered on purpose so it keeps working from the offline cache.
 */
export async function getSupabaseServer(): Promise<SupabaseClient<Database> | null> {
  if (!isSupabaseConfigured) return null;

  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component render pass, where cookies are
          // read-only. `proxy.ts` refreshes the session, so this is safe to
          // swallow.
        }
      },
    },
  });
}
