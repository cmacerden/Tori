import "server-only";
import { createClient } from "@supabase/supabase-js";

// Only extension credential RPCs use this client; website actions remain user-scoped.
export function monitoringDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || key.startsWith("replace-")) throw new Error("Monitoring is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}
