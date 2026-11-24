import "server-only";
import { z } from "zod";
import { publicQuestionSchema, validateAnswer } from "@tori/contracts";
type Options = { points: number; held?: boolean; ungraded?: boolean };
export type QuestionKey = Options & (
  | { type: "choice"; correct: string }
  | { type: "boolean"; correct: boolean }
  | { type: "short"; accepted?: string[]; manual?: boolean }
  | { type: "long" }
  | { type: "blanks"; accepted: string[][] }
  | { type: "matching"; pairs: Record<string, string> }
);
export type Grade = { status: "final"; earned: number; possible: number } | { status: "pending"; earned: null; possible: number } | { status: "excluded"; earned: null; possible: 0 };
const text = z.string().trim().min(1).max(10000);
const points = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const options = { points, held: z.boolean().optional(), ungraded: z.boolean().optional() };
const keySchema = z.discriminatedUnion("type", [
  z.object({ ...options, points: points.default(100), type: z.literal("choice"), correct: text }),
  z.object({ ...options, points: points.default(100), type: z.literal("boolean"), correct: z.boolean() }),
  z.object({ ...options, type: z.literal("short"), accepted: z.array(text).optional(), manual: z.boolean().optional() }).refine(value => value.manual === true || (value.accepted?.length ?? 0) > 0, "Automatic text needs accepted answers"),
  z.object({ ...options, type: z.literal("long") }),
  z.object({ ...options, points: points.default(100), type: z.literal("blanks"), accepted: z.array(z.array(text).min(1)).min(1) }),
  z.object({ ...options, points: points.default(100), type: z.literal("matching"), pairs: z.record(text, text).refine(value => Object.keys(value).length > 0) }),
]);
export function parseQuestionKey(value: unknown): QuestionKey { return keySchema.parse(value); }
const normalize = (value: string) => value.trim().replace(/\s+/gu, " ").toLowerCase();
const matches = (value: unknown, accepted: string[]) => typeof value === "string" && accepted.some(answer => normalize(answer) === normalize(value));
export function gradePublishedQuestion(rawQuestion: unknown, rawKey: QuestionKey, rawAnswer: unknown): Grade {
  const question = publicQuestionSchema.parse(rawQuestion);
  const key = keySchema.parse(rawKey);
  if (question.type !== key.type) throw new Error("Question/key type mismatch");
  if (question.type === "choice" && key.type === "choice" && !question.options.some(option => option.id === key.correct)) throw new Error("Unknown correct option");
  if (question.type === "blanks" && key.type === "blanks" && question.blanks.length !== key.accepted.length) throw new Error("Blank/key count mismatch");
  if (question.type === "matching" && key.type === "matching") {
    const left = question.left.map(item => item.id);
    const right = question.right.map(item => item.id);
    if (Object.keys(key.pairs).length !== left.length || left.length !== right.length ||
      !left.every(id => Object.hasOwn(key.pairs, id) && right.includes(key.pairs[id])) ||
      new Set(Object.values(key.pairs)).size !== right.length) throw new Error("Invalid matching key");
  }
  const answer = validateAnswer(question, rawAnswer);
  if (question.type === "blanks" && answer !== null) {
    const values = answer as Record<string, string>;
    return gradeQuestion(key, question.blanks.map(id => values[id] ?? ""));
  }
  return gradeQuestion(key, answer);
}
export function gradeQuestion(key: QuestionKey, answer: unknown): Grade {
  key = keySchema.parse(key);
  if (key.ungraded) return { status: "excluded", earned: null, possible: 0 };
  if (key.held || key.type === "long" || (key.type === "short" && key.manual)) return { status: "pending", earned: null, possible: key.points };
  let correct = false;
  switch (key.type) {
    case "choice": case "boolean": correct = answer === key.correct; break;
    case "short": correct = matches(answer, key.accepted ?? []); break;
    case "blanks": correct = Array.isArray(answer) && answer.length === key.accepted.length && key.accepted.every((options, i) => matches(answer[i], options)); break;
    case "matching": {
      if (answer && typeof answer === "object" && !Array.isArray(answer)) {
        const supplied = answer as Record<string, unknown>;
        const ids = Object.keys(key.pairs);
        correct = Object.keys(supplied).length === ids.length && ids.every(id => Object.hasOwn(supplied, id) && supplied[id] === key.pairs[id]);
      }
    }
  }
  return { status: "final", earned: correct ? key.points : 0, possible: key.points };
}
export { studentGrade, highestFinalizedScore } from "./release";

export function summarizeGrades(grades: Grade[]) {
  for (const grade of grades) {
    if (!["final", "pending", "excluded"].includes(grade.status)) throw new Error("Invalid grade state");
    if (!Number.isSafeInteger(grade.possible) || grade.possible < 0 ||
      (grade.status === "final" && (!Number.isSafeInteger(grade.earned) || grade.earned < 0 || grade.earned > grade.possible)) ||
      (grade.status !== "final" && grade.earned !== null) ||
      (grade.status === "excluded" && grade.possible !== 0)) throw new Error("Invalid grade record");
  }
  const possible = grades.reduce((sum, grade) => sum + grade.possible, 0);
  if (!Number.isSafeInteger(possible)) throw new Error("Score total exceeds safe integer range");
  if (grades.some(grade => grade.status === "pending")) return { status: "pending" as const, earned: null, possible, percentage: null };
  const earned = grades.reduce((sum, grade) => sum + (grade.earned ?? 0), 0);
  return { status: "final" as const, earned, possible, percentage: possible === 0 ? null : earned * 100 / possible };
}
