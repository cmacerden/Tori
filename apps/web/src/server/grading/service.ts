import "server-only";
import { z } from "zod";
import { publicQuestionSchema } from "@tori/contracts";
import { gradePublishedQuestion, type QuestionKey } from "./grade";

type RpcClient = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };

const context = z.object({
  state: z.string(),
  publicSnapshot: z.object({
    sections: z.array(z.object({
      items: z.array(z.object({ question: z.object({ id: z.string() }).passthrough(), points: z.number() }).passthrough()),
    }).passthrough()),
  }).passthrough(),
  answerKeys: z.array(z.object({ questionId: z.string(), key: z.unknown() }).passthrough()),
  answers: z.record(z.string(), z.unknown()),
}).passthrough();
const review = z.object({ attempts: z.array(z.object({ attemptId: z.uuid(), state: z.string() }).passthrough()) }).passthrough();
const reviewList = z.object({ attempts: z.array(z.object({
  attemptId: z.uuid(), studentId: z.uuid(), attemptNumber: z.number().int().positive(),
  state: z.string(), released: z.boolean(),
})) });
const reviewedAttempt = z.object({
  publicSnapshot: z.object({ sections: z.array(z.object({ items: z.array(z.object({
    question: publicQuestionSchema, points: z.number().int().nonnegative(),
  })) })) }),
  answers: z.record(z.string(), z.unknown()),
  recoveredDrafts: z.array(z.object({
    receivedAt: z.string(), expectedRevision: z.number().int().nonnegative(),
    answers: z.record(z.string(), z.unknown()),
  })).default([]),
  grades: z.array(z.object({
    questionId: z.string(), status: z.enum(["final", "pending", "excluded"]),
    earned: z.number().int().nonnegative().nullable(), possible: z.number().int().nonnegative(),
    released: z.boolean(), revision: z.number().int().nonnegative(),
  })),
});

export async function readGradingReview(db: RpcClient, activityId: string) {
  const { data, error } = await db.rpc("review_grades", { target_activity: z.uuid().parse(activityId) });
  if (error) throw new Error("Could not load attempts.");
  const attempts = reviewList.parse(data).attempts.filter(attempt => ["submitted", "timed_out"].includes(attempt.state));
  const results = [];
  for (const attempt of attempts) {
    const result = await db.rpc("review_attempt", { target_attempt: attempt.attemptId });
    if (result.error) throw new Error("Could not load review.");
    results.push({ ...attempt, ...reviewedAttempt.parse(result.data) });
  }
  return results;
}

export async function gradeFinalizedAttempt(db: RpcClient, attemptId: string) {
  const { data, error } = await db.rpc("read_grading_context", { target_attempt: attemptId });
  if (error) throw new Error("Could not load grading context.");
  const parsed = context.parse(data);
  if (!["submitted", "timed_out"].includes(parsed.state)) return { inserted: 0 };
  const keys = new Map(parsed.answerKeys.map(item => [item.questionId, item.key]));
  const grades = [];
  for (const section of parsed.publicSnapshot.sections) {
    for (const item of section.items) {
      const key = keys.get(item.question.id);
      if (key === undefined) throw new Error("Grading key missing.");
      const grade = gradePublishedQuestion(item.question, key as QuestionKey, parsed.answers[item.question.id] ?? null);
      grades.push({ questionId: item.question.id, ...grade });
    }
  }
  const saved = await db.rpc("save_question_grades", { target_attempt: attemptId, grades });
  if (saved.error) throw new Error("Could not save grades.");
  return saved.data as { inserted?: number };
}

export async function gradeActivityAttempts(db: RpcClient, activityId: string) {
  const { data, error } = await db.rpc("review_grades", { target_activity: activityId });
  if (error) throw new Error("Could not load attempts.");
  const parsed = review.parse(data);
  const finalized = parsed.attempts.filter(attempt => ["submitted", "timed_out"].includes(attempt.state));
  // Bounded concurrency: a 30-student class must not serialize 60 hosted round trips.
  for (let index = 0; index < finalized.length; index += 10) {
    await Promise.all(finalized.slice(index, index + 10).map(attempt => gradeFinalizedAttempt(db, attempt.attemptId)));
  }
  return parsed.attempts;
}
