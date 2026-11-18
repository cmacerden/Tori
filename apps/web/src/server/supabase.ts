import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
export function hasDatabaseConfig() {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!key && !key.startsWith("replace-");
}
export async function authClient() {
  if (!hasDatabaseConfig()) throw new Error("Local database is not configured.");
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: { getAll: () => store.getAll(), setAll: values => {
      // Server components cannot set cookies. Proxy handles refresh before rendering.
      try { for (const { name, value, options } of values) store.set(name, value, options); } catch {}
    } },
  });
}
export function appOrigin() {
  const value = process.env.TORI_ORIGIN ?? "http://127.0.0.1:3000";
  const url = new URL(value);
  if (url.origin !== value || (url.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(url.hostname))) throw new Error("Invalid TORI_ORIGIN.");
  return url.origin;
}