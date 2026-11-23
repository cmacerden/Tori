import { describe, expect, it } from "vitest";
import { gradeQuestion, gradePublishedQuestion, parseQuestionKey, summarizeGrades } from "../../apps/web/src/server/grading/grade";

it("defaults objective questions to one point and requires explicit text points", () => {
  expect(parseQuestionKey({ type: "choice", correct: "a" }).points).toBe(100);
  expect(() => parseQuestionKey({ type: "long" })).toThrow();
  expect(() => parseQuestionKey({ type: "short", accepted: ["answer"] })).toThrow();
});
it("allows manual short text without an automatic answer key", () => {
  expect(gradeQuestion({ type: "short", manual: true, points: 200 }, "")).toEqual({ status: "pending", earned: null, possible: 200 });
});
it("preserves accents when matching text", () => {
  expect(gradeQuestion({ type: "short", points: 100, accepted: ["café"] }, "cafe").earned).toBe(0);
});
it("rejects unknown runtime grading states", () => {
  expect(() => summarizeGrades([{ status: "invented", earned: null, possible: 100 }] as unknown as Parameters<typeof summarizeGrades>[0])).toThrow();
});

it("requires a grading key to reference actual published options", () => {
  const question = { id: "q", type: "choice", prompt: "Pick", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] };
  expect(() => gradePublishedQuestion(question, { type: "choice", points: 100, correct: "forged" }, "a")).toThrow();
  expect(() => gradePublishedQuestion(question, { type: "choice", points: 100, correct: "a" }, "forged")).toThrow();
  expect(gradePublishedQuestion(question, { type: "choice", points: 100, correct: "a" }, "a").earned).toBe(100);
});
it("keeps blank IDs aligned to the frozen public question", () => {
  expect(gradePublishedQuestion({ id: "q", type: "blanks", prompt: "Fill", blanks: ["first", "second"] }, { type: "blanks", points: 100, accepted: [["one"], ["two"]] }, { second: "two", first: "one" }).earned).toBe(100);
});

it.each([
  { type: "choice", points: 100, correct: "" },
  { type: "short", points: 100, accepted: [] },
  { type: "blanks", points: 100, accepted: [[]] },
  { type: "matching", points: 100, pairs: {} },
])("refuses invalid grading context %j", key => {
  expect(() => gradeQuestion(key as Parameters<typeof gradeQuestion>[0], null)).toThrow();
});
it("rejects impossible score records instead of reporting a score above full marks", () => {
  expect(() => summarizeGrades([{ status: "final", earned: 200, possible: 100 }])).toThrow();
});

describe("objective grading", () => {
  it("grades multiple choice and true/false exactly", () => {
    expect(gradeQuestion({ type: "choice", points: 100, correct: "a" }, "a")).toEqual({ status: "final", earned: 100, possible: 100 });
    expect(gradeQuestion({ type: "choice", points: 100, correct: "a" }, "b").earned).toBe(0);
    expect(gradeQuestion({ type: "boolean", points: 100, correct: false }, false).earned).toBe(100);
  });
  it("normalizes short text and blanks but keeps punctuation significant", () => {
    expect(gradeQuestion({ type: "short", points: 200, accepted: ["Hello world!"] }, "  HELLO   world! ").earned).toBe(200);
    expect(gradeQuestion({ type: "short", points: 200, accepted: ["Hello world!"] }, "hello world").earned).toBe(0);
    const key = { type: "blanks" as const, points: 100, accepted: [["one"], ["two"]] };
    expect(gradeQuestion(key, [" ONE ", "two"]).earned).toBe(100);
    expect(gradeQuestion(key, ["one", "wrong"]).earned).toBe(0);
  });
  it("grades the whole matching question and rejects extra or missing pairs", () => {
    const key = { type: "matching" as const, points: 100, pairs: { a: "x", b: "y" } };
    expect(gradeQuestion(key, { a: "x", b: "y" }).earned).toBe(100);
    expect(gradeQuestion(key, { a: "x", b: "y", c: "z" }).earned).toBe(0);
    expect(gradeQuestion(key, { a: "x" }).earned).toBe(0);
  });
});
describe("pending and ungraded work", () => {
  it("keeps manual and held points pending, excluding ungraded items", () => {
    expect(gradeQuestion({ type: "long", points: 300 }, null)).toEqual({ status: "pending", earned: null, possible: 300 });
    expect(gradeQuestion({ type: "choice", points: 100, correct: "a", held: true }, "a")).toEqual({ status: "pending", earned: null, possible: 100 });
    expect(gradeQuestion({ type: "choice", points: 100, correct: "a", ungraded: true }, "a")).toEqual({ status: "excluded", earned: null, possible: 0 });
  });
  it("never treats pending as zero and avoids a percentage for ungraded quizzes", () => {
    expect(summarizeGrades([{ status: "final", earned: 100, possible: 100 }, { status: "pending", earned: null, possible: 200 }])).toEqual({ status: "pending", earned: null, possible: 300, percentage: null });
    expect(summarizeGrades([{ status: "excluded", earned: null, possible: 0 }])).toEqual({ status: "final", earned: 0, possible: 0, percentage: null });
  });
});
