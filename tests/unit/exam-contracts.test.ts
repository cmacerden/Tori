import { expect, it } from "vitest";
import { quizSnapshotSchema, studentAttemptSchema, studentGradeSchema } from "../../packages/contracts/src/exams";
it("refuses scores in an unreleased student grade response", () => {
  expect(studentGradeSchema.safeParse({ status: "hidden", earned: 100 }).success).toBe(false);
  expect(studentGradeSchema.safeParse({ status: "pending", earned: 0 }).success).toBe(false);
});
it("rejects released scores outside their possible points", () => {
  expect(studentGradeSchema.safeParse({ status: "released", earned: 200, possible: 100 }).success).toBe(false);
});
it("refuses duplicate question IDs and embedded keys in quiz snapshots", () => {
  const question = { id: "q", type: "boolean", prompt: "True?" };
  expect(quizSnapshotSchema.safeParse({ title: "Quiz", questions: [question, question] }).success).toBe(false);
  expect(quizSnapshotSchema.safeParse({ title: "Quiz", questions: [{ ...question, correct: true }] }).success).toBe(false);
});
it("keeps attempt completion separate from monitoring and rejects privileged extras", () => {
  const attempt = { id: "00000000-0000-4000-8000-000000000001", completion: "in_progress", monitoring: "active", startedAt: "2026-11-24T10:00:00Z", deadlineAt: null };
  expect(studentAttemptSchema.safeParse(attempt).success).toBe(true);
  expect(studentAttemptSchema.safeParse({ ...attempt, answer_keys: {} }).success).toBe(false);
});
