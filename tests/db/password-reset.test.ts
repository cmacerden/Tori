import { expect, it } from "vitest";
import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
if (existsSync(".env.test.local")) process.loadEnvFile(".env.test.local");
const url = process.env.TEST_SUPABASE_URL;
const local = url && new URL(url);
if (!local || !["127.0.0.1", "localhost"].includes(local.hostname) || local.port !== "54321" || local.protocol !== "http:") throw new Error("Recovery tests require strictly local Supabase.");
const anon = process.env.TEST_SUPABASE_ANON_KEY, service = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY;
if (!anon || !service || service.startsWith("replace-")) throw new Error("Set local test keys first.");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
it("requires the old password for password sessions but permits a verified recovery session", async () => {
  const admin = createClient(url!, service!, options), db = createClient(url!, anon!, options);
  const email = "recovery-" + randomBytes(8).toString("hex") + "@example.test";
  const password = randomBytes(24).toString("base64url"), replacement = randomBytes(24).toString("base64url");
  const fixture = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  expect(fixture.error).toBeNull();
  const id = fixture.data.user!.id;
  try {
    expect((await db.auth.signInWithPassword({ email, password })).error).toBeNull();
    const denied = await db.auth.updateUser({ password: replacement });
    expect(denied.error).not.toBeNull();
    expect((await db.auth.signInWithPassword({ email, password })).error).toBeNull();
    const recovery = await admin.auth.admin.generateLink({ type: "recovery", email });
    expect(recovery.error).toBeNull();
    await db.auth.signOut({ scope: "local" });
    expect((await db.auth.verifyOtp({ token_hash: recovery.data.properties!.hashed_token, type: "recovery" })).error).toBeNull();
    expect((await db.auth.updateUser({ password: replacement })).error).toBeNull();
    await db.auth.signOut({ scope: "local" });
    expect((await db.auth.signInWithPassword({ email, password: replacement })).error).toBeNull();
  } finally {
    await admin.auth.admin.deleteUser(id);
  }
});