import { expect, it, vi } from "vitest";

const actor = vi.hoisted(() => vi.fn());
vi.mock("../../apps/web/src/server/auth/actor", () => ({ requireActor: actor }));

it("enables player entry and reaches authentication before database access", async () => {
  const { studentPlayerEnabled } = await import("../../apps/web/src/server/attempts/player-gate");
  const actions = await import("../../apps/web/src/server/attempts/actions");
  expect(studentPlayerEnabled).toBe(true);
  const id = "a0450000-0000-4000-8000-000000000051";
  const replies = await Promise.all([
    actions.beginPlayerAttempt({ classId: id, activityId: id, readinessId: id }),
    actions.savePlayerAnswers({ attemptId: id, answers: {}, expectedRevision: 0 }),
    actions.refreshPlayerAttempt(id),
    actions.endPlayerAttempt({ attemptId: id, intent: "submit" }),
  ]);
  for (const reply of replies) expect(reply.error).not.toContain("not enabled");
  expect(actor).toHaveBeenCalledTimes(4);
});
