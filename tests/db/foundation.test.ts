import { beforeAll, afterAll, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
if (existsSync(".env.test.local")) process.loadEnvFile(".env.test.local");
const url = process.env.TEST_SUPABASE_URL;
const local = url && new URL(url);
if (!local || !["127.0.0.1", "localhost"].includes(local.hostname) || local.port !== "54321" || local.protocol !== "http:") throw new Error("Database tests require local Supabase on http://127.0.0.1:54321.");
const anonKey = process.env.TEST_SUPABASE_ANON_KEY;
const serviceKey = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY;
if (!anonKey || !serviceKey || serviceKey.startsWith("replace-")) throw new Error("Copy .env.test.example to .env.test.local and set local test keys.");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url!, serviceKey, options);
const clients: Record<string, SupabaseClient> = {};
const ids: Record<string, string> = {};
let classId = "";
let otherClassId = "";
const digest = randomBytes(32).toString("hex");
const rotated = randomBytes(32).toString("hex");
const nonce = randomBytes(8).toString("hex");
beforeAll(async () => {
  for (const [name, role] of [["teacherA","teacher"], ["teacherB","teacher"], ["studentA","student"], ["studentB","student"], ["racer",null], ["unverified",null]] as const) {
    const email = name.toLowerCase() + "-" + nonce + "@example.test";
    const password = randomBytes(24).toString("base64url");
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: name !== "unverified", user_metadata: { role: "teacher" } });
    if (error || !data.user) throw new Error("Could not create synthetic fixture.");
    ids[name] = data.user.id;
    const db = createClient(url!, anonKey!, options);
    clients[name] = db;
    if (name === "unverified") continue;
    const login = await db.auth.signInWithPassword({ email, password });
    expect(login.error).toBeNull();
    if (role) expect((await db.rpc("setup_profile", { selected_role: role, selected_name: name })).error).toBeNull();
  }
  const created = await clients.teacherA.rpc("create_class", { class_name: "Synthetic mathematics", code_digest: digest });
  expect(created.error).toBeNull(); classId = created.data;
  const other = await clients.teacherB.rpc("create_class", { class_name: "Synthetic science", code_digest: randomBytes(32).toString("hex") });
  expect(other.error).toBeNull(); otherClassId = other.data;
});
afterAll(async () => {
  // Cleanup touches only IDs created by this run, on the strictly local target.
  if (classId) await admin.from("classes").delete().eq("id", classId);
  if (otherClassId) await admin.from("classes").delete().eq("id", otherClassId);
  for (const id of Object.values(ids)) await admin.auth.admin.deleteUser(id);
});
it("does not authorize fake metadata, unverified users, or direct role updates", async () => {
  const result = await clients.racer.rpc("create_class", { class_name: "Forbidden", code_digest: randomBytes(32).toString("hex") });
  expect(result.error).not.toBeNull();
  expect((await clients.unverified.rpc("setup_profile", { selected_role: "teacher", selected_name: "Unverified" })).error).not.toBeNull();
  expect((await clients.studentA.from("profiles").update({ role: "teacher" }).eq("id", ids.studentA)).error).not.toBeNull();
});
it("concurrent setup assigns exactly one immutable role", async () => {
  const results = await Promise.all(["teacher", "student"].map(role => clients.racer.rpc("setup_profile", { selected_role: role, selected_name: "Racer" })));
  expect(results.filter(result => !result.error)).toHaveLength(1);
  const profile = await clients.racer.from("profiles").select("id,role");
  expect(profile.data).toHaveLength(1);
});
it("isolates teacher ownership and denies private invite access", async () => {
  expect((await clients.teacherB.from("classes").select("id").eq("id", classId)).data).toEqual([]);
  expect((await clients.teacherB.rpc("edit_class", { target: classId, class_name: "Stolen" })).error).not.toBeNull();
  expect((await clients.teacherB.rpc("rotate_class_code", { target: classId, code_digest: rotated })).error).not.toBeNull();
  expect((await clients.studentA.schema("private").from("class_invite_codes").select("*")).error).not.toBeNull();
});
it("enrolls once under concurrent joins and hides other students' roster", async () => {
  expect((await clients.studentB.from("classes").select("id").eq("id", classId)).data).toEqual([]);
  const results = await Promise.all(Array.from({ length: 5 }, () => clients.studentA.rpc("join_class", { code_digest: digest })));
  expect(results.every(result => !result.error && result.data === classId)).toBe(true);
  expect((await clients.studentA.from("class_memberships").select("class_id").eq("class_id", classId)).data).toHaveLength(1);
  expect((await clients.studentA.rpc("class_roster", { target: classId })).error).not.toBeNull();
  expect((await clients.teacherA.rpc("class_roster", { target: classId })).data).toEqual([{ id: ids.studentA, display_name: "studentA" }]);
});
it("invalidates rotated codes while preserving existing membership", async () => {
  expect((await clients.teacherA.rpc("rotate_class_code", { target: classId, code_digest: rotated })).error).toBeNull();
  expect((await clients.studentB.rpc("join_class", { code_digest: digest })).data).toBeNull();
  expect((await clients.studentA.from("classes").select("id").eq("id", classId)).data).toEqual([{ id: classId }]);
  expect((await clients.studentB.rpc("join_class", { code_digest: rotated })).data).toBe(classId);
  expect((await clients.studentA.from("class_memberships").select("student_id").eq("class_id", classId)).data).toEqual([{ student_id: ids.studentA }]);
});
it("removes access immediately and rate limits guessing", async () => {
  expect((await clients.teacherB.rpc("remove_class_student", { target: classId, student: ids.studentA })).error).not.toBeNull();
  expect((await clients.teacherA.rpc("remove_class_student", { target: classId, student: ids.studentA })).error).toBeNull();
  expect((await clients.studentA.from("classes").select("id").eq("id", classId)).data).toEqual([]);
  for (let i = 0; i < 10; i++) await clients.studentB.rpc("join_class", { code_digest: randomBytes(32).toString("hex") });
  expect((await clients.studentB.rpc("join_class", { code_digest: rotated })).data).toBeNull();
});