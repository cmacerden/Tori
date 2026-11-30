import { describe, expect, it, vi } from "vitest";
import { studentGrade, highestFinalizedScore, adjustGrade } from "../../apps/web/src/server/grading/release";
import { gradeFinalizedAttempt, readGradingReview } from "../../apps/web/src/server/grading/service";

describe("grade release", () => {
  it("keeps a released lower score visible when a higher score is still pending", () => {
    expect(studentGrade([
      { released: true, status: "final", earned: 7, possible: 10, finalized: true },
      { released: false, status: "pending", earned: null, possible: 9, finalized: true },
    ])).toEqual({ status: "released", earned: 7, possible: 10 });
  });

  it("shows the newly released higher score", () => {
    expect(studentGrade([
      { released: true, status: "final", earned: 7, possible: 10, finalized: true },
      { released: true, status: "final", earned: 9, possible: 10, finalized: true },
    ])).toEqual({ status: "released", earned: 9, possible: 10 });
  });

  it("does not let a lower retake reduce the highest finalized score", () => {
    expect(highestFinalizedScore([
      { finalized: true, status: "final", earned: 9, possible: 10 },
      { finalized: true, status: "final", earned: 5, possible: 10 },
    ])).toEqual({ earned: 9, possible: 10 });
  });

  it("never reports a finalized score as pending", () => {
    const result = studentGrade([{ finalized: true, status: "final", earned: 8, possible: 10, released: false }]);
    expect(result.status).not.toBe("pending");
  });

  it("does not expose a released flag on an unfinished attempt", () => {
    expect(studentGrade([{ finalized: false, status: "final", earned: 9, possible: 10, released: true }])).toEqual({ status: "hidden" });
  });

  it("sends the review revision and reports a stale review", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: "PT409", message: "stale" } });
    await expect(adjustGrade({ rpc }, {
      attemptId: "a0500000-0000-4000-8000-000000000041", questionId: "q1", earned: 400, revision: 2,
    })).rejects.toThrow(/another tab/i);
    expect(rpc).toHaveBeenCalledWith("adjust_grade", {
      target_attempt: "a0500000-0000-4000-8000-000000000041", target_question: "q1", earned: 400, expected_revision: 2,
    });
  });

  it("grades a finalized attempt from frozen context and saves the rows", async () => {
    const attemptId = "a0500000-0000-4000-8000-000000000041";
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: {
        state: "submitted",
        publicSnapshot: { sections: [{ items: [
          { question: { id: "q1", type: "boolean", prompt: "True?" }, points: 500 },
          { question: { id: "q2", type: "long", prompt: "Essay" }, points: 500 },
        ] }] },
        answerKeys: [
          { questionId: "q1", key: { type: "boolean", points: 500, correct: true } },
          { questionId: "q2", key: { type: "long", points: 500 } },
        ],
        answers: { q1: true, q2: "essay" },
      }, error: null })
      .mockResolvedValueOnce({ data: { inserted: 2 }, error: null });
    await gradeFinalizedAttempt({ rpc }, attemptId);
    expect(rpc).toHaveBeenNthCalledWith(1, "read_grading_context", { target_attempt: attemptId });
    expect(rpc).toHaveBeenNthCalledWith(2, "save_question_grades", {
      target_attempt: attemptId,
      grades: [
        { questionId: "q1", status: "final", earned: 500, possible: 500 },
        { questionId: "q2", status: "pending", earned: null, possible: 500 },
      ],
    });
  });

  it("does not grade an in-progress attempt", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { state: "in_progress", publicSnapshot: { sections: [] }, answerKeys: [], answers: {} }, error: null });
    await gradeFinalizedAttempt({ rpc }, "a0500000-0000-4000-8000-000000000043");
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("loads finalized reviews without grading or opening active answers", async () => {
    const attemptId = "a0500000-0000-4000-8000-000000000041";
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: { attempts: [
        { attemptId, studentId: "a0500000-0000-4000-8000-000000000002", attemptNumber: 1, state: "submitted", released: false },
        { attemptId: "a0500000-0000-4000-8000-000000000043", studentId: "a0500000-0000-4000-8000-000000000002", attemptNumber: 2, state: "in_progress", released: false },
      ] }, error: null })
      .mockResolvedValueOnce({ data: {
        publicSnapshot: { sections: [{ items: [{ question: { id: "q1", type: "boolean", prompt: "True?" }, points: 500 }] }] },
        answers: { q1: true }, grades: [{ questionId: "q1", status: "final", earned: 500, possible: 500, released: false, revision: 2 }],
        recoveredDrafts: [{ receivedAt: "2026-11-30T10:00:00Z", expectedRevision: 1, answers: { q1: false } }],
        answerKeys: ["must not leave the server"],
      }, error: null });
    const results = await readGradingReview({ rpc }, "a0500000-0000-4000-8000-000000000021");
    expect(results).toHaveLength(1);
    expect(results[0].grades[0].revision).toBe(2);
    expect(results[0].recoveredDrafts[0].answers).toEqual({ q1: false });
    expect(results[0]).not.toHaveProperty("answerKeys");
    expect(rpc.mock.calls.map(call => call[0])).toEqual(["review_grades", "review_attempt"]);
  });
});
