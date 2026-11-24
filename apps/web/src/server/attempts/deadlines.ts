import "server-only";
import { z } from "zod";

const reconcileInput = z.object({
  batchSize: z.number().int().min(1).max(100).default(100),
}).strict();
const reconcileResult = z.object({
  reconciled: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
}).strict();

type RpcClient = { rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };

// Bounded leased batches; the database supplies its own clock and never trusts
// a client-supplied time.
export async function reconcileDeadlines(db: RpcClient, input: unknown = {}) {
  const { batchSize } = reconcileInput.parse(input);
  const { data, error } = await db.rpc("reconcile_deadlines", { batch_size: batchSize });
  if (error) throw new Error("Could not reconcile deadlines. Try again.");
  return reconcileResult.parse(data);
}
