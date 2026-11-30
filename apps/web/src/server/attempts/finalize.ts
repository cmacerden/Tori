import "server-only";
import { z } from "zod";

const uuid = z.uuid();
const finalizeInput = z.object({
  attemptId: uuid,
  intent: z.enum(["submit", "student_stop"]),
}).strict();
const closeInput = z.object({
  attemptId: uuid,
  expectedRevision: z.number().int().positive(),
}).strict();
const transitionResult = z.object({
  attemptId: uuid,
  state: z.enum(["submitted", "timed_out", "student_stopped", "teacher_ended"]),
  monitoringEnded: z.boolean().optional(),
  completed: z.boolean().optional(),
}).strict();

type RpcClient = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };

// Students submit or stop an untimed attempt; timed stops are rejected by the
// database transition. A teacher closure uses its own ownership/revision check.
export async function finalizeAttempt(db: RpcClient, input: unknown) {
  const { attemptId, intent } = finalizeInput.parse(input);
  const { data, error } = await db.rpc("submit_attempt", { target_attempt: attemptId, intent });
  if (error) throw new Error("Could not end this attempt. Reload and try again.");
  return transitionResult.parse(data);
}

export async function closeAttempt(db: RpcClient, input: unknown) {
  const { attemptId, expectedRevision } = closeInput.parse(input);
  const { data, error } = await db.rpc("teacher_close_attempt", {
    target_attempt: attemptId, expected_revision: expectedRevision,
  });
  if (error) throw new Error("Could not close this session. Reload and try again.");
  return transitionResult.parse(data);
}
