import { expect, it, vi } from "vitest";

it("reconciles expired attempts in leased batches of at most 100", async () => {
  const { reconcileDeadlines } = await import("../../apps/web/src/server/attempts/deadlines");
  const rpc = vi.fn().mockResolvedValue({ data: { reconciled: 37, remaining: 2 }, error: null });
  const result = await reconcileDeadlines({ rpc }, {});
  expect(rpc).toHaveBeenCalledWith("reconcile_deadlines", { batch_size: 100 });
  expect(result).toEqual({ reconciled: 37, remaining: 2 });
});

it("rejects oversized batches and forged server times", async () => {
  const { reconcileDeadlines } = await import("../../apps/web/src/server/attempts/deadlines");
  const rpc = vi.fn().mockResolvedValue({ data: { reconciled: 0, remaining: 0 }, error: null });
  await expect(reconcileDeadlines({ rpc }, { batchSize: 101 })).rejects.toThrow();
  await expect(reconcileDeadlines({ rpc }, {
    batchSize: 10, now: "2030-01-01T00:00:00Z",
  } as never)).rejects.toThrow();
  expect(rpc).not.toHaveBeenCalled();
});
