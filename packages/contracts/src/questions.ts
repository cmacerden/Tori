import { z } from "zod";
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const label = z.string().trim().min(1).max(10000);
const item = z.object({ id, label }).strict();
const items = z.array(item).min(1).max(100)
  .refine(values => new Set(values.map(value => value.id)).size === values.length, "Duplicate IDs")
  .refine(values => new Set(values.map(value => value.label.replace(/\s+/gu, " "))).size === values.length, "Duplicate displayed labels");
const base = { id, prompt: label };
export const publicQuestionSchema = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("choice"), options: items.refine(values => values.length >= 2) }).strict(),
  z.object({ ...base, type: z.literal("boolean") }).strict(),
  z.object({ ...base, type: z.literal("short") }).strict(),
  z.object({ ...base, type: z.literal("long") }).strict(),
  z.object({ ...base, type: z.literal("blanks"), blanks: z.array(id).min(1).max(100).refine(values => new Set(values).size === values.length) }).strict(),
  z.object({ ...base, type: z.literal("matching"), left: items, right: items }).strict(),
]);
export type PublicQuestion = z.infer<typeof publicQuestionSchema>;
export type Answer = string | boolean | Record<string, string> | null;
export function validateAnswer(rawQuestion: unknown, rawAnswer: unknown): Answer {
  const question = publicQuestionSchema.parse(rawQuestion);
  if (rawAnswer === null) return null;
  if (question.type === "boolean") return z.boolean().parse(rawAnswer);
  if (question.type === "short" || question.type === "long") return z.string().max(100000).parse(rawAnswer);
  if (question.type === "choice") {
    const answer = id.parse(rawAnswer);
    if (!question.options.some(option => option.id === answer)) throw new Error("Unknown option ID");
    return answer;
  }
  const answer = z.record(id, z.string().max(100000)).parse(rawAnswer);
  const allowed = question.type === "blanks" ? question.blanks : question.left.map(value => value.id);
  if (Object.keys(answer).some(key => !allowed.includes(key))) throw new Error("Unknown answer ID");
  if (question.type === "matching" && Object.values(answer).some(value => !question.right.some(item => item.id === value))) throw new Error("Unknown matching option ID");
  return answer;
}
