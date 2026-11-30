import { z } from "zod";
import { answersSchema, validateAnswer, type Answers, type PlayerAttempt } from "@tori/contracts";

const prefix = "tori:attempt-draft:";
const draftSchema = z.object({
  revision: z.number().int().nonnegative(), answers: answersSchema, updatedAt: z.number().nonnegative(),
}).strict();
export type LocalDraft = z.infer<typeof draftSchema>;
export const draftKey = (studentId: string, attemptId: string) => `${prefix}${studentId}:${attemptId}`;

export function clearOtherDrafts(storage: Storage, studentId?: string) {
  for (let index = storage.length - 1; index >= 0; index--) {
    const key = storage.key(index)!;
    if (key.startsWith(prefix) && (!studentId || !key.startsWith(`${prefix}${studentId}:`))) storage.removeItem(key);
  }
}

export function validatePlayerAnswers(attempt: PlayerAttempt, values: Answers) {
  answersSchema.parse(values);
  const questions = new Map(attempt.snapshot.sections.flatMap(section => section.items.map(item => [item.question.id, item.question] as const)));
  for (const [id, answer] of Object.entries(values)) {
    const question = questions.get(id);
    if (!question) throw new Error("Unknown question");
    validateAnswer(question, answer);
  }
  return values;
}

export function readDraft(storage: Storage, attempt: PlayerAttempt): LocalDraft | null {
  const key = draftKey(attempt.studentId, attempt.attemptId);
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    const draft = draftSchema.parse(JSON.parse(raw));
    if (Date.now() - draft.updatedAt > 24 * 60 * 60_000) { storage.removeItem(key); return null; }
    validatePlayerAnswers(attempt, draft.answers);
    return draft;
  } catch { throw new Error("The local draft could not be read. It has not been deleted."); }
}

export function answerSignature(answers: Answers) {
  return JSON.stringify(Object.fromEntries(Object.entries(answers).sort(([a], [b]) => a.localeCompare(b)).map(([id, value]) =>
    [id, value && typeof value === "object" ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value])));
}

export function remainingSeconds(deadline: string | null, serverNow: number) {
  return deadline === null ? null : Math.max(0, Math.ceil((Date.parse(deadline) - serverNow) / 1000));
}
