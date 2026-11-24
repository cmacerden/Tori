import "server-only";
import { z } from "zod";

const answerId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const answer = z.union([
  z.string().max(100000),
  z.boolean(),
  z.record(answerId, z.string().max(100000)),
  z.null(),
]);
const saveInput = z.object({
  attemptId: z.uuid(),
  expectedRevision: z.number().int().nonnegative(),
  answers: z.record(answerId, answer).refine(values => Object.keys(values).length <= 500, "Too many answers"),
}).strict();
const saveResult = z.object({
  revision: z.number().int().positive(),
  savedAt: z.iso.datetime({ offset: true }),
  late: z.boolean(),
}).strict();

type RpcClient = { rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };

// The caller must use a verified, student-scoped Supabase client. No client
// clock is accepted; the database records the save time and deadline decision.
export async function saveAnswers(db: RpcClient, input: unknown) {
  const { attemptId, expectedRevision, answers } = saveInput.parse(input);
  const { data, error } = await db.rpc("save_answers", {
    target_attempt: attemptId, expected_revision: expectedRevision, answers,
  });
  if (error) throw new Error("Could not save answers. Reload the exam and try again.");
  return saveResult.parse(data);
}
