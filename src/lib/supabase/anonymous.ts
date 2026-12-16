import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/** No user at all. Storage policies decide what this client may read. */
export const supabaseAnonymous = () =>
  createClient(env().NEXT_PUBLIC_SUPABASE_URL, env().NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
