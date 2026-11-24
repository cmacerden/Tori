import { expect, it, vi } from "vitest";

const attemptId = "a0300000-0000-4000-8000-000000000001";
const answer = { revision: 3, savedAt: "2026-11-24T10:05:00Z", late: false };

it("saves revisioned answers through the database transition", async () => {
  const { saveAnswers } = await import("../../apps/web/src/server/attempts/save");
  const rpc = vi.fn().mockResolvedValue({ data: answer, error: null });
  const result = await saveAnswers({ rpc }, {
    attemptId, expectedRevision: 2, answers: { q1: true, q2: "cell" },
  });
  expect(rpc).toHaveBeenCalledWith("save_answers", {
    target_attempt: attemptId, expected_revision: 2, answers: { q1: true, q2: "cell" },
  });
  expect(result).toEqual(answer);
});

it("rejects client clocks, oversized answers and malformed keys", async () => {
  const { saveAnswers } = await import("../../apps/web/src/server/attempts/save");
  const rpc = vi.fn().mockResolvedValue({ data: answer, error: null });
  await expect(saveAnswers({ rpc }, {
    attemptId, expectedRevision: 2, answers: {}, clientTime: "2026-11-24T10:05:00Z",
  } as never)).rejects.toThrow();
  await expect(saveAnswers({ rpc }, {
    attemptId, expectedRevision: 2, answers: { q1: "x".repeat(100001) },
  })).rejects.toThrow();
  await expect(saveAnswers({ rpc }, {
    attemptId, expectedRevision: 2, answers: { "bad id": "x" },
  })).rejects.toThrow();
  expect(rpc).not.toHaveBeenCalled();
});

it("finalizes submit and untimed stop without accepting a client deadline", async () => {
  const { finalizeAttempt } = await import("../../apps/web/src/server/attempts/finalize");
  const rpc = vi.fn().mockResolvedValue({ data: { attemptId, state: "submitted" }, error: null });
  await finalizeAttempt({ rpc }, { attemptId, intent: "submit" });
  await finalizeAttempt({ rpc }, { attemptId, intent: "student_stop" });
  expect(rpc).toHaveBeenNthCalledWith(1, "submit_attempt", { target_attempt: attemptId, intent: "submit" });
  expect(rpc).toHaveBeenNthCalledWith(2, "submit_attempt", { target_attempt: attemptId, intent: "student_stop" });
  await expect(finalizeAttempt({ rpc }, {
    attemptId, intent: "submit", deadlineAt: "2030-01-01T00:00:00Z",
  } as never)).rejects.toThrow();
  await expect(finalizeAttempt({ rpc }, {
    attemptId, intent: "timeout",
  } as never)).rejects.toThrow();
});

it("requires an expected revision for teacher closure", async () => {
  const { closeAttempt } = await import("../../apps/web/src/server/attempts/finalize");
  const rpc = vi.fn().mockResolvedValue({ data: { attemptId, state: "teacher_ended" }, error: null });
  await closeAttempt({ rpc }, { attemptId, expectedRevision: 4 });
  expect(rpc).toHaveBeenCalledWith("teacher_close_attempt", { target_attempt: attemptId, expected_revision: 4 });
  await expect(closeAttempt({ rpc }, { attemptId } as never)).rejects.toThrow();
});
