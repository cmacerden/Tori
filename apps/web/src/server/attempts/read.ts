import "server-only";
import { z } from "zod";
import { playerActivitySchema, playerAttemptSchema } from "@tori/contracts";

type RpcClient = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> };

export async function readStudentActivities(db: RpcClient, classId: string) {
  const { data, error } = await db.rpc("list_student_quizzes", { target_class: z.uuid().parse(classId) });
  if (error) throw new Error("Could not load exams.");
  return z.array(playerActivitySchema).parse(data);
}

export async function readPlayerAttempt(db: RpcClient, attemptId: string) {
  const { data, error } = await db.rpc("read_student_attempt", { target_attempt: z.uuid().parse(attemptId) });
  if (error) throw new Error("Could not load this attempt.");
  return playerAttemptSchema.parse(data);
}
