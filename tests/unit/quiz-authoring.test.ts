import { expect, it } from "vitest";
it("validates teacher fields, converts decimal points, and keeps keys private", async () => {
  const { publicationFromForm } = await import("../../apps/web/src/server/quizzes/authoring");
  const form = new FormData();
  Object.entries({ title: "Cells", theme: "#3b5ccc", target: "2", duration: "20", attempts: "2", count: "2",
    "q0.type": "choice", "q0.prompt": "Choose", "q0.section": "Basics", "q0.points": "1.25", "q0.options": "Animal\nPlant", "q0.correct": "2",
    "q1.type": "long", "q1.prompt": "Explain", "q1.section": "Writing", "q1.points": "3", "q1.held": "on",
  }).forEach(([key, value]) => form.set(key, value));
  const result = publicationFromForm(form);
  expect(result.publicSnapshot).toMatchObject({ actualItemCount: 2, durationMinutes: 20, attemptLimit: 2 });
  expect(result.publicSnapshot.sections).toHaveLength(2);
  expect(result.publicSnapshot.sections[0].items[0].points).toBe(125);
  expect(result.privateSnapshot.answerKeys[0].key).toMatchObject({ type: "choice", correct: "o2" });
  expect(JSON.stringify(result.publicSnapshot)).not.toMatch(/correct|answerKeys|accepted/);
  form.set("q0.points", "1.001");
  expect(() => publicationFromForm(form)).toThrow();
  form.set("q0.points", "1");
  form.delete("q1.points");
  expect(() => publicationFromForm(form)).toThrow();
});

it("builds true/false, automatic text, blanks and matching from teacher input", async () => {
  const { publicationFromForm } = await import("../../apps/web/src/server/quizzes/authoring");
  const form = new FormData();
  Object.entries({ title: "Mixed", theme: "#3b5ccc", target: "4", duration: "", attempts: "1", count: "4",
    "q0.type": "boolean", "q0.prompt": "True?", "q0.correct": "false",
    "q1.type": "short", "q1.prompt": "Name", "q1.points": "2", "q1.answers": "cell\nCell",
    "q2.type": "blanks", "q2.prompt": "Fill", "q2.answers": "cell|Cell\nwall",
    "q3.type": "matching", "q3.prompt": "Match", "q3.pairs": "A=One\nB=Two",
  }).forEach(([key, value]) => form.set(key, value));
  const result = publicationFromForm(form);
  expect(result.publicSnapshot.durationMinutes).toBeNull();
  expect(result.privateSnapshot.answerKeys.map(item => item.key)).toMatchObject([
    { type: "boolean", correct: false, points: 100 },
    { type: "short", accepted: ["cell", "Cell"], points: 200 },
    { type: "blanks", accepted: [["cell", "Cell"], ["wall"]] },
    { type: "matching" },
  ]);
  form.set("q3.pairs", "missing separator");
  expect(() => publicationFromForm(form)).toThrow();
  form.set("count", "501");
  expect(() => publicationFromForm(form)).toThrow();
});

it("stores unfinished fields privately and restores the draft without accepting action metadata", async () => {
  const { draftFromForm, formFromDraft } = await import("../../apps/web/src/server/quizzes/authoring");
  const form = new FormData();
  form.set("title", "Unfinished"); form.set("count", "1");
  form.set("q0.type", "short"); form.set("q0.answers", "private answer");
  form.set("revision", "999"); form.set("$ACTION_ID", "ignored");
  const draft = draftFromForm(form);
  expect(draft).toEqual({ title: "Unfinished", count: "1", "q0.type": "short", "q0.answers": "private answer" });
  expect(formFromDraft(draft).get("q0.answers")).toBe("private answer");
  form.set("q500.prompt", "Too many");
  expect(() => draftFromForm(form)).toThrow();
});

it("does not encode matching solutions in public IDs or pair order", async () => {
  const { publicationFromForm } = await import("../../apps/web/src/server/quizzes/authoring");
  const form = new FormData();
  Object.entries({ title: "Match", theme: "#3b5ccc", target: "1", attempts: "1", count: "1",
    "q0.type": "matching", "q0.prompt": "Match", "q0.pairs": "A=Zebra\nB=Apple" }).forEach(([k, v]) => form.set(k, v));
  const question = publicationFromForm(form).publicSnapshot.sections[0].items[0].question;
  if (question.type !== "matching") throw new Error("Expected matching");
  expect(question.right.map(item => item.label)).toEqual(["Apple", "Zebra"]);
  expect([...question.left, ...question.right].every(item => /^[a-f0-9-]{36}$/.test(item.id))).toBe(true);
});
it("preserves exact hundredths for supported large point values", async () => {
  const { publicationFromForm } = await import("../../apps/web/src/server/quizzes/authoring");
  const form = new FormData();
  Object.entries({ title: "Exact points", theme: "#3b5ccc", target: "1", count: "1", attempts: "1",
    "q0.type": "boolean", "q0.prompt": "True?", "q0.correct": "true", "q0.points": "70368744177664.01" }).forEach(([k,v]) => form.set(k,v));
  expect(publicationFromForm(form).publicSnapshot.sections[0].items[0].points).toBe(7036874417766401);
  form.set("q0.points", "90071992547409.92");
  expect(() => publicationFromForm(form)).toThrow();
});
