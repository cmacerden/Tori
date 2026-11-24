import "server-only";
import { publicQuestionSchema } from "@tori/contracts";
import { z } from "zod";

const uuid = z.uuid();
const snapshot = z.object({
  title: z.string().min(1).max(200),
  theme: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  targetItemCount: z.number().int().min(1).max(500),
  actualItemCount: z.number().int().min(1).max(500),
  durationMinutes: z.number().int().min(1).max(1440).nullable(),
  attemptLimit: z.number().int().min(1).max(100),
  sections: z.array(z.object({
    id: z.string(), heading: z.string(), items: z.array(z.object({ question: publicQuestionSchema, points: z.number().int().nonnegative() }).strict()),
  }).strict()),
}).strict();
const startResult = z.object({
  attemptId: uuid, monitoringSessionId: uuid, versionId: uuid,
  attemptNumber: z.number().int().positive(), resumed: z.boolean(),
  startedAt: z.iso.datetime({ offset: true }), deadlineAt: z.iso.datetime({ offset: true }).nullable(),
  snapshot,
}).strict();

type StartInput = { classId: string; activityId: string; readinessId: string };
type RpcClient = { rpc: (name: string, args: Record<string, string>) => Promise<{ data: unknown; error: { message: string } | null }> };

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
