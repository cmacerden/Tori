import { afterEach, expect, it, vi } from "vitest";
import { answersSchema, playerAttemptSchema, saveAnswersResultSchema } from "@tori/contracts";
import { playerFixture } from "../fixtures/player";
import { PlayerSession, type PlayerServices } from "../../apps/web/src/features/attempts/player-session";
import { answerSignature, clearOtherDrafts, draftKey, readDraft, remainingSeconds } from "../../apps/web/src/features/attempts/player-state";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; }, key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); },
    removeItem: key => { data.delete(key); }, clear: () => data.clear(),
  };
}
function setup(attempt = structuredClone(playerFixture)) {
  vi.useFakeTimers();
  const services = {
    save: vi.fn<PlayerServices["save"]>().mockImplementation(async input => ({
      data: { revision: input.expectedRevision + 1, savedAt: attempt.serverNow, late: false },
    })),
    refresh: vi.fn<PlayerServices["refresh"]>().mockResolvedValue({ data: attempt }),
    end: vi.fn<PlayerServices["end"]>().mockResolvedValue({ data: { ...attempt, state: "submitted", endedAt: attempt.serverNow } }),
    ended: vi.fn(),
  };
  const storage = memoryStorage();
  const session = new PlayerSession(attempt, services);
  session.mount(storage);
  return { session, services, storage, key: draftKey(attempt.studentId, attempt.attemptId) };
}
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("persists before autosave and drains only after server confirmation", async () => {
  const { session, services, storage, key } = setup();
  session.edit("q1", false);
  expect(JSON.parse(storage.getItem(key)!).answers).toEqual({ q1: false });
  expect(services.save).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(800);
  expect(services.save).toHaveBeenCalledWith({ attemptId: playerFixture.attemptId, expectedRevision: 0, answers: { q1: false } });
  expect(session.snapshot()).toMatchObject({ dirty: false, attempt: { revision: 1 } });
  expect(storage.getItem(key)).toBeNull();
});

it("does not erase edits made during an in-flight save", async () => {
  const { session, services, storage, key } = setup();
  let resolve!: (value: Awaited<ReturnType<PlayerServices["save"]>>) => void;
  services.save.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  session.edit("q3", "first");
  const saving = session.save();
  await Promise.resolve();
  session.edit("q3", "newer");
  resolve({ data: { revision: 1, savedAt: playerFixture.serverNow, late: false } });
  await saving;
  expect(session.snapshot()).toMatchObject({ answers: { q3: "newer" }, dirty: true });
  expect(JSON.parse(storage.getItem(key)!).answers.q3).toBe("newer");
  await session.save();
  expect(services.save.mock.lastCall![0]).toMatchObject({ expectedRevision: 1, answers: { q3: "newer" } });
});

it("failed saves preserve the draft and prevent submission", async () => {
  const { session, services, storage, key } = setup();
  services.save.mockResolvedValue({ error: "Offline" });
  session.edit("q1", true);
  await session.finish("submit");
  expect(services.end).not.toHaveBeenCalled();
  expect(session.snapshot()).toMatchObject({ dirty: true, busy: false, message: "Offline" });
  expect(storage.getItem(key)).not.toBeNull();
});

it("serializes submission after the latest full-answer save", async () => {
  const { session, services } = setup();
  session.edit("q3", "answer");
  await session.finish("submit");
  expect(services.save.mock.invocationCallOrder[0]).toBeLessThan(services.end.mock.invocationCallOrder[0]);
  expect(session.snapshot().attempt.state).toBe("submitted");
  expect(services.ended).toHaveBeenCalled();
});

it("permits blank submission without manufacturing answer values", async () => {
  const { session, services } = setup();
  await session.finish("submit");
  expect(services.save).not.toHaveBeenCalled();
  expect(services.end).toHaveBeenCalledWith({ attemptId: playerFixture.attemptId, intent: "submit" });
});

it("keeps untimed stop distinct from submission and preserves its local unsaved copy", async () => {
  const attempt = { ...structuredClone(playerFixture), deadlineAt: null };
  const { session, services, storage, key } = setup(attempt);
  services.end.mockResolvedValue({ data: { ...attempt, state: "student_stopped", endedAt: attempt.serverNow } });
  session.edit("q3", "not submitted");
  await session.finish("student_stop");
  expect(services.save).not.toHaveBeenCalled();
  expect(services.end).toHaveBeenCalledWith({ attemptId: attempt.attemptId, intent: "student_stop" });
  expect(session.snapshot()).toMatchObject({ dirty: true, attempt: { state: "student_stopped" } });
  expect(storage.getItem(key)).not.toBeNull();
});

it("stale conflicts keep both copies and require an explicit resolution", async () => {
  const { session, services } = setup();
  session.edit("q3", "local");
  services.refresh.mockResolvedValue({ data: { ...playerFixture, revision: 1, answers: { q3: "server" } } });
  await session.refresh();
  expect(session.snapshot()).toMatchObject({ conflict: true, answers: { q3: "local" }, attempt: { answers: { q3: "server" } } });
  await session.finish("submit");
  expect(services.end).not.toHaveBeenCalled();
  session.keepLocalCopy();
  await session.save();
  expect(services.save.mock.lastCall![0]).toMatchObject({ expectedRevision: 1, answers: { q3: "local" } });
});

it("server-copy selection explicitly discards only this attempt's local draft", async () => {
  const { session, services, storage, key } = setup();
  session.edit("q3", "local");
  services.refresh.mockResolvedValue({ data: { ...playerFixture, revision: 1, answers: { q3: "server" } } });
  await session.refresh();
  session.useServerCopy();
  expect(session.snapshot()).toMatchObject({ conflict: false, dirty: false, answers: { q3: "server" } });
  expect(storage.getItem(key)).toBeNull();
});

it("requires a fresh server copy after a rejected save before conflict resolution", async () => {
  const { session, services } = setup();
  session.edit("q3", "local");
  services.save.mockResolvedValue({ error: "Conflict", conflict: true });
  await session.save();
  session.useServerCopy();
  expect(session.snapshot()).toMatchObject({ answers: { q3: "local" }, conflictNeedsRefresh: true });
  services.refresh.mockResolvedValue({ data: { ...playerFixture, revision: 1, answers: { q3: "server" } } });
  await session.refresh();
  session.useServerCopy();
  expect(session.snapshot()).toMatchObject({ answers: { q3: "server" }, dirty: false, conflict: false });
});

it("coalesces repeated refreshes instead of queueing unbounded work behind a slow request", async () => {
  const { session, services } = setup();
  let finish!: (value: Awaited<ReturnType<PlayerServices["refresh"]>>) => void;
  services.refresh.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const requests = [session.refresh(), session.refresh(), session.refresh()];
  await Promise.resolve();
  expect(services.refresh).toHaveBeenCalledTimes(1);
  finish({ data: playerFixture });
  await Promise.all(requests);
});

it("restores a stale local draft without automatically overwriting the server", () => {
  const { storage, key } = setup();
  storage.setItem(key, JSON.stringify({ revision: 0, answers: { q3: "offline draft" }, updatedAt: Date.now() }));
  const services = { save: vi.fn(), refresh: vi.fn(), end: vi.fn(), ended: vi.fn() };
  const session = new PlayerSession({ ...playerFixture, revision: 1, answers: { q3: "server" } }, services);
  session.mount(storage);
  expect(session.snapshot()).toMatchObject({ dirty: true, conflict: true, answers: { q3: "offline draft" } });
  expect(services.save).not.toHaveBeenCalled();
});

it("lost-ack refresh recognizes the saved copy without inventing a conflict", async () => {
  const { session, services, storage, key } = setup();
  session.edit("q3", "same");
  services.refresh.mockResolvedValue({ data: { ...playerFixture, revision: 1, answers: { q3: "same" } } });
  await session.refresh();
  expect(session.snapshot()).toMatchObject({ dirty: false, conflict: false });
  expect(storage.getItem(key)).toBeNull();
});

it("late recovery never submits or changes the server answer copy", async () => {
  const { session, services } = setup();
  session.edit("q3", "late draft");
  services.save.mockResolvedValue({ data: { revision: 0, savedAt: playerFixture.deadlineAt!, late: true } });
  await session.finish("submit");
  expect(services.end).not.toHaveBeenCalled();
  expect(session.snapshot()).toMatchObject({ recovered: true, dirty: false, answers: { q3: "late draft" }, attempt: { answers: {} } });
});

it("client countdown checks the server instead of submitting early on clock changes", async () => {
  const { session, services } = setup();
  vi.advanceTimersByTime(21 * 60_000);
  session.tick();
  await Promise.resolve();
  await Promise.resolve();
  expect(services.refresh).toHaveBeenCalled();
  expect(services.end).not.toHaveBeenCalled();
});

it("ended-server refresh keeps an unsaved offline draft separate", async () => {
  const { session, services, storage, key } = setup();
  session.edit("q3", "unsaved");
  services.refresh.mockResolvedValue({ data: { ...playerFixture, state: "timed_out", endedAt: playerFixture.deadlineAt } });
  await session.refresh();
  expect(session.snapshot()).toMatchObject({ answers: { q3: "unsaved" }, dirty: true, attempt: { state: "timed_out", answers: {} } });
  expect(storage.getItem(key)).not.toBeNull();
});

it("reports unavailable storage without silently claiming a durable draft", () => {
  const { session } = setup();
  session.mount(undefined);
  session.edit("q3", "unsaved");
  expect(session.snapshot().storageError).toContain("Local backup failed");
});

it("rejects oversized edits without discarding the prior answer draft", () => {
  const { session, storage, key } = setup();
  session.edit("q3", "kept");
  session.edit("q4", "x".repeat(100001));
  expect(session.snapshot().answers).toEqual({ q3: "kept" });
  expect(JSON.parse(storage.getItem(key)!).answers).toEqual({ q3: "kept" });
  expect(session.snapshot().message).toContain("not accepted");
  expect(answersSchema.safeParse(Object.fromEntries(
    Array.from({ length: 6 }, (_, index) => [`q${index}`, "x".repeat(100000)]),
  )).success).toBe(false);
});

it("does not restore a cleared local backup from a response arriving after logout/unmount", async () => {
  const { session, services, storage, key } = setup();
  let finish!: (value: Awaited<ReturnType<PlayerServices["save"]>>) => void;
  services.save.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  session.edit("q3", "first");
  const saving = session.save();
  await Promise.resolve();
  session.edit("q3", "newer");
  session.dispose();
  clearOtherDrafts(storage);
  finish({ data: { revision: 1, savedAt: playerFixture.serverNow, late: false } });
  await saving;
  expect(storage.getItem(key)).toBeNull();
});

it("clears another student's drafts, preserves unrelated storage, and validates recovered fields", () => {
  const storage = memoryStorage();
  const own = draftKey(playerFixture.studentId, playerFixture.attemptId);
  const other = draftKey("a0450000-0000-4000-8000-000000000003", playerFixture.attemptId);
  storage.setItem(own, JSON.stringify({ revision: 0, answers: { q6: { l1: "r1", l2: "r2" } }, updatedAt: Date.now() }));
  storage.setItem(other, "old account");
  storage.setItem("unrelated", "keep");
  clearOtherDrafts(storage, playerFixture.studentId);
  expect(storage.getItem(other)).toBeNull();
  expect(readDraft(storage, playerFixture)?.answers.q6).toEqual({ l1: "r1", l2: "r2" });
  storage.setItem(own, JSON.stringify({ revision: 0, answers: { unknown: true }, updatedAt: Date.now() }));
  expect(() => readDraft(storage, playerFixture)).toThrow("not been deleted");
  expect(storage.getItem(own)).not.toBeNull();
  clearOtherDrafts(storage);
  expect(storage.getItem(own)).toBeNull();
  expect(storage.getItem("unrelated")).toBe("keep");
});

it("compares maps independent of key order and handles timer boundaries", () => {
  expect(answerSignature({ q5: { b2: "b", b1: "a" }, q1: false })).toBe(answerSignature({ q1: false, q5: { b1: "a", b2: "b" } }));
  expect(remainingSeconds(null, 0)).toBeNull();
  expect(remainingSeconds("2026-11-29T00:00:01Z", Date.parse("2026-11-29T00:00:00.001Z"))).toBe(1);
  expect(remainingSeconds(playerFixture.serverNow, Date.parse(playerFixture.serverNow))).toBe(0);
});

it("rejects keys/grades in student projections and accepts zero-revision late replies", () => {
  expect(playerAttemptSchema.safeParse({ ...playerFixture, answerKeys: [] }).success).toBe(false);
  expect(saveAnswersResultSchema.parse({ revision: 0, savedAt: playerFixture.serverNow, late: true }).revision).toBe(0);
});
