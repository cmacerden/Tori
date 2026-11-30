import "server-only";
import { saveAnswersInputSchema, saveAnswersResultSchema } from "@tori/contracts";

type RpcClient = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };

// The caller must use a verified, student-scoped Supabase client. No client
// clock is accepted; the database records the save time and deadline decision.
export async function saveAnswers(db: RpcClient, input: unknown) {
  const { attemptId, expectedRevision, answers } = saveAnswersInputSchema.parse(input);
  const { data, error } = await db.rpc("save_answers", {
    target_attempt: attemptId, expected_revision: expectedRevision, answers,
  });
  if (error) throw new Error("Could not save answers.", { cause: error });
  return saveAnswersResultSchema.parse(data);
}
