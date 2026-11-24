import { expect, it, vi } from "vitest";

it("starts through the database reservation and returns only a safe snapshot", async () => {
  const { startAttempt } = await import("../../apps/web/src/server/attempts/start");
  const rpc = vi.fn().mockResolvedValue({ data: {
    attemptId: "a0200000-0000-4000-8000-000000000031",
    monitoringSessionId: "a0200000-0000-4000-8000-000000000032",
    versionId: "a0200000-0000-4000-8000-000000000033",
    attemptNumber: 1, resumed: false,
    startedAt: "2026-11-24T01:00:00Z", deadlineAt: "2026-11-24T01:20:00Z",
    snapshot: { title: "Quiz", theme: "#123456", targetItemCount: 1, actualItemCount: 1, durationMinutes: 20, attemptLimit: 1, sections: [{ id: "s1", heading: "Basics", items: [{ question: { id: "q1", type: "boolean", prompt: "True?" }, points: 100 }] }] },
  }, error: null });
  const result = await startAttempt({ rpc }, {
    classId: "a0200000-0000-4000-8000-000000000011",
    activityId: "a0200000-0000-4000-8000-000000000021",
    readinessId: "a0200000-0000-4000-8000-000000000041",
  });
  expect(rpc).toHaveBeenCalledWith("start_quiz_attempt", {
    target_class: "a0200000-0000-4000-8000-000000000011",
    target_activity: "a0200000-0000-4000-8000-000000000021",
    readiness: "a0200000-0000-4000-8000-000000000041",
  });
  expect(result).toMatchObject({ attemptNumber: 1, resumed: false, snapshot: { title: "Quiz" } });
});

it("rejects response fields that could expose private keys", async () => {
  const { startAttempt } = await import("../../apps/web/src/server/attempts/start");
  const rpc = vi.fn().mockResolvedValue({ data: {
    attemptId: "a0200000-0000-4000-8000-000000000031",
    monitoringSessionId: "a0200000-0000-4000-8000-000000000032",
    versionId: "a0200000-0000-4000-8000-000000000033",
    attemptNumber: 1, resumed: false, startedAt: "2026-11-24T01:00:00Z", deadlineAt: null,
    snapshot: { title: "Quiz", theme: "#123456", targetItemCount: 1, actualItemCount: 1, durationMinutes: null, attemptLimit: 1, sections: [{ id: "s1", heading: "Basics", items: [{ question: { id: "q1", type: "boolean", prompt: "True?" }, points: 100 }] }] },
    privateSnapshot: { answerKeys: [] },
  }, error: null });
  await expect(startAttempt({ rpc }, { classId: "a0200000-0000-4000-8000-000000000011", activityId: "a0200000-0000-4000-8000-000000000021", readinessId: "a0200000-0000-4000-8000-000000000041" })).rejects.toThrow();
});
