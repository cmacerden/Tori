import { expect, it } from "vitest";
import { publicQuestionSchema, validateAnswer } from "../../packages/contracts/src/questions";
const question = { id: "q1", type: "choice", prompt: "Choose one", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] };
it("refuses answer keys in student-facing questions", () => {
  expect(publicQuestionSchema.safeParse({ ...question, correct: "a" }).success).toBe(false);
});
it("rejects duplicate option IDs", () => {
  expect(publicQuestionSchema.safeParse({ ...question, options: [{ id: "a", label: "A" }, { id: "a", label: "B" }] }).success).toBe(false);
});
it("rejects unknown choice IDs while allowing unanswered work", () => {
  expect(validateAnswer(question, "b")).toBe("b");
  expect(validateAnswer(question, null)).toBeNull();
  expect(() => validateAnswer(question, "forged")).toThrow();
});
it("rejects unknown blank and matching IDs", () => {
  expect(() => validateAnswer({ id: "q", type: "blanks", prompt: "Fill in", blanks: ["x"] }, { y: "answer" })).toThrow();
  expect(() => validateAnswer({ id: "q", type: "matching", prompt: "Match", left: [{ id: "a", label: "A" }], right: [{ id: "b", label: "B" }] }, { a: "unknown" })).toThrow();
});
