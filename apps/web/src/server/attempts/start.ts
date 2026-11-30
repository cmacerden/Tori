import "server-only";
import { publishedQuizSchema } from "@tori/contracts";
import { z } from "zod";

const uuid = z.uuid();
const startResult = z.object({
  attemptId: uuid, monitoringSessionId: uuid, versionId: uuid,
  attemptNumber: z.number().int().positive(), resumed: z.boolean(),
  startedAt: z.iso.datetime({ offset: true }), deadlineAt: z.iso.datetime({ offset: true }).nullable(),
  snapshot: publishedQuizSchema,
}).strict();

type StartInput = { classId: string; activityId: string; readinessId: string };
type RpcClient = { rpc: (name: string, args: Record<string, string>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };

// The caller must use a verified, student-scoped Supabase client. The RPC
// repeats authorization under the database locks; this module has no timer input.
export async function startAttempt(db: RpcClient, input: StartInput) {
  const { classId, activityId, readinessId } = z.object({ classId: uuid, activityId: uuid, readinessId: uuid }).strict().parse(input);
  const { data, error } = await db.rpc("start_quiz_attempt", {
    target_class: classId, target_activity: activityId, readiness: readinessId,
  });
  if (error) throw new Error("Could not start or resume this exam.");
  return startResult.parse(data);
}
