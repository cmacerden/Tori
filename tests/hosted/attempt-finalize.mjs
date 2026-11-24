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
  !/^p02-attempt-student-[a-f0-9]+@example\.invalid$/.test(fixture.student.email)) {
  throw new Error("Refusing a mismatched project or nonsynthetic fixture.");
}
const options = {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(30000) }) },
};
const studentDb = createClient(url.href, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, options);

// Readiness lasts 60 seconds. Wait for the seed transaction to commit so the
// start fires immediately after, and stay under Supabase's sign-in rate limit.
async function signInWhenReady(db, email) {
  for (let attempt = 1; attempt <= 40; attempt += 1) {
    const result = await db.auth.signInWithPassword({ email, password: fixture.password });
    if (!result.error) return result;
    if (attempt === 40) throw new Error("Timed out waiting for the synthetic fixture; apply the seed SQL, then rerun.");
    await new Promise(resolve => setTimeout(resolve, 15000));
  }
}

async function readAttempt(attemptId) {
  const [attempt, answers, sessions] = await Promise.all([
    studentDb.from("attempts").select("id,state").eq("id", attemptId).single(),
    studentDb.from("answers").select("question_id,answer,revision").eq("attempt_id", attemptId),
    studentDb.from("monitoring_sessions").select("id,state").eq("attempt_id", attemptId),
  ]);
  assert.equal(attempt.error, null, "Attempt unreadable: " + JSON.stringify(attempt.error));
  assert.equal(answers.error, null, "Answers unreadable: " + JSON.stringify(answers.error));
  assert.equal(sessions.error, null, "Sessions unreadable: " + JSON.stringify(sessions.error));
  return { attempt: attempt.data, answers: answers.data, sessions: sessions.data };
}

try {
  const login = await signInWhenReady(studentDb, fixture.student.email);
  assert.equal(login.error, null, "Synthetic student login failed");
  const start = await studentDb.rpc("start_quiz_attempt", {
    target_class: fixture.classId, target_activity: fixture.activity1, readiness: fixture.readiness1[0],
  });
  assert.equal(start.error, null, "Start failed: " + JSON.stringify(start.error));
  const attemptId = start.data.attemptId;

  // Five simultaneous saves at revision 0: one wins, the rest see a stale revision.
  const payloads = [true, false, true, false, true];
  const saves = await Promise.all(payloads.map(q1 => studentDb.rpc("save_answers", {
    target_attempt: attemptId, expected_revision: 0, answers: { q1 },
  })));
  const wonIndex = saves.findIndex(result => !result.error);
  assert.notEqual(wonIndex, -1, "One concurrent save must win: " + JSON.stringify(saves.map(result => result.error?.code ?? result.data.revision)));
  assert.equal(saves[wonIndex].data.revision, 1, "The winning save must produce revision 1");
  assert.equal(saves[wonIndex].data.late, false);
  const stale = saves.filter((_, index) => index !== wonIndex);
  assert.equal(stale.length, 4);
  for (const result of stale) assert.equal(result.error?.code, "PT409", "Losing saves must report a stale revision");
  const winnerValue = payloads[wonIndex];
  const saved = await readAttempt(attemptId);
  assert.deepEqual(saved.answers, [{ question_id: "q1", answer: winnerValue, revision: 1 }], "Only the winning save may be stored");

  // A save racing submission either commits before finalization or is refused.
  const nextValue = !winnerValue;
  const [racingSave, submit] = await Promise.all([
    studentDb.rpc("save_answers", { target_attempt: attemptId, expected_revision: 1, answers: { q1: nextValue } }),
    studentDb.rpc("submit_attempt", { target_attempt: attemptId, intent: "submit" }),
  ]);
  assert.equal(submit.error, null, "Submit must succeed: " + JSON.stringify(submit.error));
  assert.equal(submit.data.state, "submitted");
  assert.equal(submit.data.completed, true);
  if (racingSave.error) assert.equal(racingSave.error.code, "55000", "A save after the end must be rejected");
  else assert.equal(racingSave.data.revision, 2);
  const after = await readAttempt(attemptId);
  assert.equal(after.attempt.state, "submitted");
  assert.equal(after.answers.length, 1, "Submission must not duplicate answers");
  assert.equal(after.answers[0].answer, racingSave.error ? winnerValue : nextValue, "Stored answers must match the last accepted save");
  assert.equal(after.answers[0].revision, racingSave.error ? 1 : 2);
  assert.equal(after.sessions.filter(row => row.state === "active").length, 0, "Submission must end monitoring");

  const late = await studentDb.rpc("save_answers", { target_attempt: attemptId, expected_revision: after.answers[0].revision, answers: { q1: true } });
  assert.equal(late.error?.code, "55000", "Saves after submission must be rejected");
  console.log(`PASS: five simultaneous saves produced one revision; save/submit race ${racingSave.error ? "rejected the save" : "committed the save before submission"}; post-submit saves rejected.`);
} finally {
  await studentDb.auth.signOut();
}
