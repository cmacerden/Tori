import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";

// Opt-in hosted test. Do not print env values or save auth responses.
process.loadEnvFile("apps/web/.env.local");
const project = process.env.TORI_HOSTED_TEST_PROJECT;
const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
if (!project || url.hostname !== `${project}.supabase.co` ||
  process.env.TORI_HOSTED_STUDENT_EMAIL !== "p03-hosted-student@example.com" ||
  !process.env.TORI_HOSTED_STUDENT_PASSWORD) {
  throw new Error("Explicit matching development project and synthetic student credentials required.");
}
const db = createClient(url.href, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(30_000) }) },
});
const classId = "a0410000-0000-4000-8000-000000000011";
const activityId = "a0410000-0000-4000-8000-000000000021";
const readiness = Array.from({ length: 10 }, (_, i) =>
  `a0420000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`);

try {
  const { error } = await db.auth.signInWithPassword({
    email: process.env.TORI_HOSTED_STUDENT_EMAIL, password: process.env.TORI_HOSTED_STUDENT_PASSWORD,
  });
  assert.equal(error, null, "Synthetic student login failed");
  const before = await db.from("attempts").select("id").eq("activity_id", activityId);
  assert.equal(before.error, null);
  assert.equal(before.data.length, 0, "Synthetic activity already has an attempt; do not seed.");
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    await input.question("Signed in. Run hosted-concurrency-seed.sql NOW, then press Enter within 15 seconds: ");
  } finally {
    input.close();
  }
  const starts = await Promise.all(readiness.map(id =>
    db.rpc("start_quiz_attempt", { target_class: classId, target_activity: activityId, readiness: id })));
  const failures = starts.filter(result => result.error);
  assert.ok(failures.every(result => result.error.code === "42501"),
    `Only revoked-credential denials are allowed: ${JSON.stringify(failures.map(r => r.error?.code))}`);
  const data = starts.filter(result => !result.error).map(result => result.data);
  assert.ok(data.length > 0, "At least one request must start successfully");
  assert.equal(data.filter(row => row.resumed === false).length, 1, "Exactly one reservation");
  assert.equal(data.filter(row => row.resumed === true).length, data.length - 1, "Other successful callers resume");
  assert.equal(new Set(data.map(row => row.attemptId)).size, 1, "One attempt ID");
  assert.equal(new Set(data.map(row => row.monitoringSessionId)).size, 1, "One session ID");
  assert.ok(data.every(row => row.attemptNumber === 1 &&
    new Date(row.deadlineAt) - new Date(row.startedAt) === 20 * 60 * 1000), "Full shared server duration");
  const attempts = await db.from("attempts").select("id,state,attempt_number").eq("activity_id", activityId);
  assert.equal(attempts.error, null);
  assert.deepEqual(attempts.data, [{ id: data[0].attemptId, state: "in_progress", attempt_number: 1 }]);
  const sessions = await db.from("monitoring_sessions").select("id,attempt_id,state").eq("attempt_id", data[0].attemptId);
  assert.equal(sessions.error, null);
  assert.deepEqual(sessions.data, [{ id: data[0].monitoringSessionId, attempt_id: data[0].attemptId, state: "active" }]);
  console.log(`PASS: ten simultaneous authenticated HTTP starts created one attempt/session; ${data.length - 1} resumed, ${failures.length} revoked credentials denied.`);
} finally {
  await db.auth.signOut();
}
