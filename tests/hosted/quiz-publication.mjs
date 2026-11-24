import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

// Opt-in only. This does not replace or weaken the loopback-only test:db guards.
process.loadEnvFile("apps/web/.env.local");
const fixturePath = process.env.TORI_QUIZ_BROWSER_FIXTURE;
const targetProject = process.env.TORI_HOSTED_TEST_PROJECT;
if (!fixturePath || !targetProject) throw new Error("Explicit synthetic fixture and development project required.");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
if (url.hostname !== `${targetProject}.supabase.co` || fixture.project !== targetProject ||
  !/^p02-teachera-[a-f0-9]+@example\.invalid$/.test(fixture.actors.teacherA.email)) {
  throw new Error("Refusing a mismatched project or nonsynthetic fixture.");
}
const db = createClient(url.href, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(20000) }) },
});
try {
  const login = await db.auth.signInWithPassword({ email: fixture.actors.teacherA.email, password: fixture.password });
  assert.equal(login.error, null, "Synthetic teacher login failed");
  const classroom = await db.from("classes").select("id,name,teacher_id").eq("id", fixture.classId).single();
  assert.equal(classroom.error, null);
  assert.equal(classroom.data.name, "Synthetic quiz browser check");
  assert.equal(classroom.data.teacher_id, login.data.user.id);
  const id = randomUUID();
  const draft = { count: "1", title: "Synthetic concurrent publication" };
  const created = await db.rpc("write_quiz", { target_class: fixture.classId, target: id, expected_revision: 0, draft });
  assert.equal(created.error, null);
  const publication = {
    title: "Synthetic concurrent publication", theme: "#3b5ccc", targetItemCount: 1, actualItemCount: 1,
    durationMinutes: 20, attemptLimit: 1, sections: [{ id: "s1", heading: "Questions", items: [
      { question: { id: "q1", type: "boolean", prompt: "True?" }, points: 100 },
    ] }],
  };
  const secret = { answerKeys: [{ questionId: "q1", key: { type: "boolean", points: 100, correct: true } }] };
  const results = await Promise.all(Array.from({ length: 5 }, () => db.rpc("write_quiz", {
    target_class: fixture.classId, target: id, expected_revision: 1, draft, pub: publication, secret,
  })));
  assert.equal(results.filter(result => !result.error).length, 1, "Exactly one concurrent writer must win");
  assert.equal(results.filter(result => result.error?.code === "PT409" && result.status === 409).length, 4,
    "Other writers must report revision conflicts: " + JSON.stringify(results.map(result => result.error && { code: result.error.code, message: result.error.message })));
  const versions = await db.from("quiz_versions").select("id,revision,public_snapshot").eq("activity_id", id);
  assert.equal(versions.error, null); assert.equal(versions.data.length, 1);
  assert.equal(versions.data[0].revision, 2);
  const current = await db.from("activities").select("revision,state,published_version_id").eq("id", id).single();
  assert.equal(current.error, null);
  assert.deepEqual(current.data, { revision: 2, state: "published", published_version_id: versions.data[0].id });
  console.log("PASS: five concurrent publications produce one atomic version and four revision conflicts.");
} finally {
  await db.auth.signOut();
}
