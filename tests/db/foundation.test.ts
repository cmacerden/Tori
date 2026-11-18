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
if (!anonKey || !serviceKey || serviceKey.startsWith("replace-")) throw new Error("Set local test keys in .env.test.local.");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url!, serviceKey, options);
const clients: Record<string, SupabaseClient> = {};
const ids: Record<string, string> = {};
let classId = "", otherClassId = "", code = "", rotated = "";
const nonce = randomBytes(8).toString("hex");
beforeAll(async () => {
  for (const [name, role] of [["teacherA","teacher"], ["teacherB","teacher"], ["studentA","student"], ["studentB","student"], ["limited","student"], ["racer",null], ["unverified",null]] as const) {
    const email = name.toLowerCase() + "-" + nonce + "@example.test";
    const password = randomBytes(24).toString("base64url");
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: name !== "unverified", user_metadata: { role: "teacher" } });
    if (created.error || !created.data.user) throw new Error("Could not create synthetic fixture.");
    ids[name] = created.data.user.id;
    const db = createClient(url!, anonKey!, options);
    clients[name] = db;
    const login = await db.auth.signInWithPassword({ email, password });
    if (name === "unverified") { expect(login.error?.code).toBe("email_not_confirmed"); continue; }
    expect(login.error).toBeNull();
    if (role) expect((await db.rpc("setup_profile", { selected_role: role, selected_name: name })).error).toBeNull();
  }
  const created = await clients.teacherA.rpc("create_class", { class_name: "Synthetic mathematics" });
  expect(created.error).toBeNull();
  classId = created.data[0].class_id; code = created.data[0].invite_code;
  expect(code).toMatch(/^[A-Za-z0-9_-]{22}$/);
  const other = await clients.teacherB.rpc("create_class", { class_name: "Synthetic science" });
  expect(other.error).toBeNull(); otherClassId = other.data[0].class_id;
});
afterAll(async () => {
  if (classId) await admin.from("classes").delete().eq("id", classId);
  if (otherClassId) await admin.from("classes").delete().eq("id", otherClassId);
  for (const id of Object.values(ids)) await admin.auth.admin.deleteUser(id);
});
it("does not authorize fake metadata or direct role updates", async () => {
  expect((await clients.racer.rpc("create_class", { class_name: "Forbidden" })).error).not.toBeNull();
  expect((await clients.studentA.from("profiles").update({ role: "teacher" }).eq("id", ids.studentA)).error).not.toBeNull();
});
it("concurrent setup assigns exactly one immutable role", async () => {
  const results = await Promise.all(["teacher", "student"].map(role => clients.racer.rpc("setup_profile", { selected_role: role, selected_name: "Racer" })));
  expect(results.filter(result => !result.error)).toHaveLength(1);
  const profile = await clients.racer.from("profiles").select("id,role");
  expect(profile.error).toBeNull(); expect(profile.data).toHaveLength(1);
});
it("isolates teacher ownership and denies private invite access", async () => {
  const other = await clients.teacherB.from("classes").select("id").eq("id", classId);
  expect(other.error).toBeNull(); expect(other.data).toEqual([]);
  expect((await clients.teacherB.rpc("edit_class", { target: classId, class_name: "Stolen" })).error).not.toBeNull();
  expect((await clients.teacherB.rpc("rotate_class_code", { target: classId })).error).not.toBeNull();
  expect((await clients.studentA.schema("private").from("class_invite_codes").select("*")).error).not.toBeNull();
  expect((await clients.teacherA.rpc("create_class", { class_name: "Chosen code", code_digest: "a".repeat(64) })).error).not.toBeNull();
});
it("enrolls once under concurrent joins and protects the roster", async () => {
  const unseen = await clients.studentB.from("classes").select("id").eq("id", classId);
  expect(unseen.error).toBeNull(); expect(unseen.data).toEqual([]);
  const results = await Promise.all(Array.from({ length: 5 }, () => clients.studentA.rpc("join_class", { invite_code: code })));
  expect(results.every(result => !result.error && result.data === classId)).toBe(true);
  const membership = await clients.studentA.from("class_memberships").select("class_id").eq("class_id", classId);
  expect(membership.error).toBeNull(); expect(membership.data).toHaveLength(1);
  expect((await clients.studentA.rpc("class_roster", { target: classId })).error).not.toBeNull();
  const roster = await clients.teacherA.rpc("class_roster", { target: classId });
  expect(roster.error).toBeNull(); expect(roster.data).toEqual([{ id: ids.studentA, display_name: "studentA" }]);
});
it("invalidates rotated codes while preserving membership", async () => {
  const rotation = await clients.teacherA.rpc("rotate_class_code", { target: classId });
  expect(rotation.error).toBeNull(); rotated = rotation.data;
  expect(rotated).toMatch(/^[A-Za-z0-9_-]{22}$/); expect(rotated).not.toBe(code);
  const old = await clients.studentB.rpc("join_class", { invite_code: code });
  expect(old.error).toBeNull(); expect(old.data).toBeNull();
  const joined = await clients.studentB.rpc("join_class", { invite_code: rotated });
  expect(joined.error).toBeNull(); expect(joined.data).toBe(classId);
  const own = await clients.studentA.from("class_memberships").select("student_id").eq("class_id", classId);
  expect(own.error).toBeNull(); expect(own.data).toEqual([{ student_id: ids.studentA }]);
});
it("removes access immediately", async () => {
  expect((await clients.teacherB.rpc("remove_class_student", { target: classId, student: ids.studentA })).error).not.toBeNull();
  expect((await clients.teacherA.rpc("remove_class_student", { target: classId, student: ids.studentA })).error).toBeNull();
  const result = await clients.studentA.from("classes").select("id").eq("id", classId);
  expect(result.error).toBeNull(); expect(result.data).toEqual([]);
});
it("allows the tenth enrollment request and blocks the eleventh", async () => {
  for (let i = 0; i < 9; i++) {
    const invalid = await clients.limited.rpc("join_class", { invite_code: randomBytes(16).toString("base64url") });
    expect(invalid.error).toBeNull(); expect(invalid.data).toBeNull();
  }
  const tenth = await clients.limited.rpc("join_class", { invite_code: rotated });
  expect(tenth.error).toBeNull(); expect(tenth.data).toBe(classId);
  const eleventh = await clients.limited.rpc("join_class", { invite_code: rotated });
  expect(eleventh.error).toBeNull(); expect(eleventh.data).toBeNull();
});