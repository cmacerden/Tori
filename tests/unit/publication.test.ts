import { expect, it } from "vitest";

it("publishes mixed questions without leaking private answer keys", async () => {
  const { buildPublicationSnapshots } = await import("../../apps/web/src/server/quizzes/publication");
  const snapshots = buildPublicationSnapshots({
    title: "Biology check",
    theme: "#3b5ccc",
    targetItemCount: 3,
    durationMinutes: 20,
    attemptLimit: 2,
    sections: [{
      id: "basics",
      heading: "Basics",
      items: [
        {
          question: { id: "q1", type: "choice", prompt: "Choose", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] },
          key: { type: "choice", correct: "a" },
        },
        {
          question: { id: "q2", type: "short", prompt: "Name it" },
          key: { type: "short", points: 200, accepted: ["cell"] },
        },
        {
          question: { id: "q3", type: "long", prompt: "Explain" },
          key: { type: "long", points: 300, held: true },
        },
      ],
    }],
  });

  expect(snapshots.publicSnapshot).toMatchObject({
    title: "Biology check",
    targetItemCount: 3,
    actualItemCount: 3,
    durationMinutes: 20,
    attemptLimit: 2,
  });
  expect(JSON.stringify(snapshots.publicSnapshot)).not.toMatch(/correct|accepted/);
  expect(snapshots.privateSnapshot.answerKeys).toHaveLength(3);
});

it("rejects a draft whose sections exceed the 500-question publication limit", async () => {
  const { buildPublicationSnapshots } = await import("../../apps/web/src/server/quizzes/publication");
  const items = Array.from({ length: 501 }, (_, index) => ({
    question: { id: `q${index}`, type: "boolean", prompt: `Question ${index}` },
    key: { type: "boolean", correct: true },
  }));
  expect(() => buildPublicationSnapshots({
    title: "Too large",
    theme: "#3b5ccc",
    targetItemCount: 500,
    durationMinutes: null,
    attemptLimit: 1,
    sections: [
      { id: "one", heading: "One", items: items.slice(0, 250) },
      { id: "two", heading: "Two", items: items.slice(250) },
    ],
  })).toThrow(/500/);
});
