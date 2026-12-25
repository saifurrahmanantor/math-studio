/** Optional Supabase client. Without the two public variables the app keeps everything in this browser. */
import type { SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const cloudEnabled = Boolean(url && key);

let client: Promise<SupabaseClient> | null = null;
export function supabase(): Promise<SupabaseClient> | null {
  if (!cloudEnabled) return null;
  client ??= import('@supabase/supabase-js').then((m) => m.createClient(url, key));
  return client;
}
export async function accessToken(): Promise<string | null> {
  const c = await supabase();
  return c ? (await c.auth.getSession()).data.session?.access_token ?? null : null;
}
