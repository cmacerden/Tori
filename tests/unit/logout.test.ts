import { expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { endSession } from "../../apps/web/src/server/auth/session";
it("clears the real SDK's local session when token revocation is unavailable", async () => {
  const key = "logout-test";
  const stored = new Map<string, string>([[key, JSON.stringify({
    access_token: "synthetic-access-token", refresh_token: "synthetic-refresh-token",
    expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: "bearer",
    user: { id: "00000000-0000-0000-0000-000000000001", aud: "authenticated", role: "authenticated", email: "synthetic@example.test" },
  })]]);
  const db = createClient("http://127.0.0.1:54321", "synthetic-anon-key", {
    auth: { storageKey: key, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false,
      storage: { getItem: (name) => stored.get(name) ?? null, setItem: (name, value) => { stored.set(name, value); }, removeItem: (name) => { stored.delete(name); } } },
    global: { fetch: async () => new Response(JSON.stringify({ message: "temporary outage" }), { status: 503, headers: { "content-type": "application/json" } }) },
  });
  const result = await endSession(db.auth);
  expect(result.error).not.toBeNull();
  expect(stored.has(key)).toBe(false);
});