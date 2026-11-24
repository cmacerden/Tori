import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

// Opt-in only. This does not replace or weaken the loopback-only test:db guards.
process.loadEnvFile("apps/web/.env.local");
const fixturePath = process.env.TORI_ATTEMPT_FIXTURE;
const targetProject = process.env.TORI_HOSTED_TEST_PROJECT;
if (!fixturePath || !targetProject) throw new Error("Explicit synthetic fixture and development project required.");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
if (url.hostname !== `${targetProject}.supabase.co` || fixture.project !== targetProject ||
  !/^p02-attempt-teacher-[a-f0-9]+@example\.invalid$/.test(fixture.teacher.email) ||
  !/^p02-attempt-student-[a-f0-9]+@example\.invalid$/.test(fixture.student.email)) {
  throw new Error("Refusing a mismatched project or nonsynthetic fixture.");
}
const options = {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(30000) }) },
};
const studentDb = createClient(url.href, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, options);
const teacherDb = createClient(url.href, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, options);

// Readiness lasts 60 seconds. Wait for the seed transaction to commit so the
// starts fire immediately after, and stay under Supabase's sign-in rate limit.
async function signInWhenReady(db, email) {
  for (let attempt = 1; attempt <= 40; attempt += 1) {
    const result = await db.auth.signInWithPassword({ email, password: fixture.password });
    if (!result.error) return result;
    if (attempt === 40) throw new Error("Timed out waiting for the synthetic fixture; apply the seed SQL, then rerun.");
    await new Promise(resolve => setTimeout(resolve, 15000));
  }
}

try {
  const studentLogin = await signInWhenReady(studentDb, fixture.student.email);
  assert.equal(studentLogin.error, null, "Synthetic student login failed");
  const teacherLogin = await teacherDb.auth.signInWithPassword({ email: fixture.teacher.email, password: fixture.password });
  assert.equal(teacherLogin.error, null, "Synthetic teacher login failed");

  // Ten simultaneous starts at limit 1 must reserve one attempt and resume it nine times.
  const starts = await Promise.all(fixture.readiness1.map(readiness => studentDb.rpc("start_quiz_attempt", {
    target_class: fixture.classId, target_activity: fixture.activity1, readiness,
  })));
  const failures = starts.filter(result => result.error);
  assert.equal(failures.length, 0, "All starts must succeed: " + JSON.stringify(failures.map(result => ({ code: result.error.code, message: result.error.message }))));
  const data = starts.map(result => result.data);
  assert.equal(new Set(data.map(row => row.attemptId)).size, 1, "Exactly one attempt must exist");
  assert.equal(new Set(data.map(row => row.monitoringSessionId)).size, 1, "Exactly one monitoring session must exist");
  assert.equal(data.filter(row => row.resumed === false).length, 1, "Exactly one caller must create the attempt");
  assert.equal(data.filter(row => row.resumed === true).length, 9, "Nine callers must resume the attempt");
  for (const row of data) {
    assert.equal(row.attemptNumber, 1);
    assert.equal(new Date(row.deadlineAt) - new Date(row.startedAt), 20 * 60 * 1000, "Each student gets the full server duration");
  }
  const attempts = await studentDb.from("attempts").select("id,state,attempt_number").eq("activity_id", fixture.activity1);
  assert.equal(attempts.error, null);
  assert.deepEqual(attempts.data, [{ id: data[0].attemptId, state: "in_progress", attempt_number: 1 }]);
  const sessions = await studentDb.from("monitoring_sessions").select("id,attempt_id,state").eq("attempt_id", data[0].attemptId);
  assert.equal(sessions.error, null);
  assert.deepEqual(sessions.data, [{ id: data[0].monitoringSessionId, attempt_id: data[0].attemptId, state: "active" }]);

  // A start racing a republication must reserve the version current at its lock, and freeze publication after it.
  const draft = { count: "1", title: "Synthetic attempt race" };
  const publication = {
    title: "Synthetic attempt race", theme: "#3b5ccc", targetItemCount: 1, actualItemCount: 1,
    durationMinutes: 20, attemptLimit: 1, sections: [{ id: "s1", heading: "Questions", items: [
      { question: { id: "q1", type: "boolean", prompt: "True?" }, points: 100 },
    ] }],
  };
  const secret = { answerKeys: [{ questionId: "q1", key: { type: "boolean", points: 100, correct: true } }] };
  const [raceStart, racePublish] = await Promise.all([
    studentDb.rpc("start_quiz_attempt", { target_class: fixture.classId, target_activity: fixture.activity2, readiness: fixture.readiness2 }),
    teacherDb.rpc("write_quiz", { target_class: fixture.classId, target: fixture.activity2, expected_revision: 1, draft, pub: publication, secret }),
  ]);
  assert.equal(raceStart.error, null, "The racing start must succeed: " + JSON.stringify(raceStart.error));
  const activity = await teacherDb.from("activities").select("id,state,revision,published_version_id,first_started_at").eq("id", fixture.activity2).single();
  assert.equal(activity.error, null);
  assert.ok(activity.data.first_started_at, "The start must freeze publication");
  const versions = await teacherDb.from("quiz_versions").select("id,revision").eq("activity_id", fixture.activity2).order("revision");
  assert.equal(versions.error, null);
  const republished = versions.data.find(row => row.revision === 2)?.id;
  if (racePublish.error) {
    assert.equal(racePublish.error.code, "55000", "A frozen publication must fail with 55000: " + JSON.stringify(racePublish.error));
    assert.equal(raceStart.data.versionId, fixture.version2, "A frozen publication must reserve the existing version");
  } else {
    assert.ok(republished, "A committed publication must create the next version");
    assert.equal(raceStart.data.versionId, republished, "A committed publication must reserve the new version");
  }
  assert.equal(activity.data.published_version_id, raceStart.data.versionId, "The reserved version must be the current published version");
  const raceSessions = await studentDb.from("monitoring_sessions").select("id").eq("attempt_id", raceStart.data.attemptId);
  assert.equal(raceSessions.error, null);
  assert.equal(raceSessions.data.length, 1, "The race must create one monitoring session");
  console.log(`PASS: ten simultaneous starts reserved one attempt; start/republish race preserved the reserved version (publication ${racePublish.error ? "rejected as frozen" : "committed before start"}).`);
} finally {
  await studentDb.auth.signOut();
  await teacherDb.auth.signOut();
}
