import type { SupabaseClient } from "@supabase/supabase-js";
export async function endSession(auth: SupabaseClient["auth"]) {
  // The pinned SDK removes local cookies before trying server-side revocation.
  return auth.signOut({ scope: "local" });
}