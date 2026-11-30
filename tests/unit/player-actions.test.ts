import { beforeEach, expect, it, vi } from "vitest";
import { playerFixture } from "../fixtures/player";

const services = vi.hoisted(() => ({
  actor: vi.fn(), start: vi.fn(), save: vi.fn(), end: vi.fn(), read: vi.fn(),
}));
vi.mock("../../apps/web/src/server/attempts/player-gate", () => ({ studentPlayerEnabled: true }));
vi.mock("../../apps/web/src/server/auth/actor", () => ({ requireActor: services.actor }));
vi.mock("../../apps/web/src/server/attempts/start", () => ({ startAttempt: services.start }));
vi.mock("../../apps/web/src/server/attempts/save", () => ({ saveAnswers: services.save }));
vi.mock("../../apps/web/src/server/attempts/finalize", () => ({ finalizeAttempt: services.end }));
vi.mock("../../apps/web/src/server/attempts/read", () => ({ readPlayerAttempt: services.read }));

import {
  beginPlayerAttempt, refreshPlayerAttempt, savePlayerAnswers, endPlayerAttempt,
} from "../../apps/web/src/server/attempts/actions";

const startInput = {
  classId: playerFixture.classId, activityId: playerFixture.activityId,
  readinessId: "a0450000-0000-4000-8000-000000000042",
};
const saveInput = { attemptId: playerFixture.attemptId, expectedRevision: 0, answers: {} };
const endInput = { attemptId: playerFixture.attemptId, intent: "submit" as const };

beforeEach(() => { vi.resetAllMocks(); });

it.each(["Authentication service unreachable", "NEXT_REDIRECT"])(
  "returns player errors instead of navigating away when authentication fails: %s",
  async message => {
    services.actor.mockRejectedValue(new Error(message));
    for (const action of [
      () => beginPlayerAttempt(startInput), () => refreshPlayerAttempt(playerFixture.attemptId),
      () => savePlayerAnswers(saveInput), () => endPlayerAttempt(endInput),
    ]) await expect(action()).resolves.toMatchObject({ error: expect.any(String) });
    expect(services.actor).toHaveBeenCalledTimes(4);
    expect(services.actor).toHaveBeenCalledWith("student");
    for (const service of [services.start, services.save, services.end, services.read]) {
      expect(service).not.toHaveBeenCalled();
    }
  },
);

it("still authorizes and delegates each successful player operation", async () => {
  const db = {};
  const saved = { revision: 1, savedAt: playerFixture.serverNow, late: false };
  services.actor.mockResolvedValue({ db });
  services.start.mockResolvedValue({ attemptId: playerFixture.attemptId });
  services.save.mockResolvedValue(saved);
  services.end.mockResolvedValue({ attemptId: playerFixture.attemptId });
  services.read.mockResolvedValue(playerFixture);
  expect(await beginPlayerAttempt(startInput)).toEqual({ data: playerFixture });
  expect(await refreshPlayerAttempt(playerFixture.attemptId)).toEqual({ data: playerFixture });
  expect(await savePlayerAnswers(saveInput)).toEqual({ data: saved });
  expect(await endPlayerAttempt(endInput)).toEqual({ data: playerFixture });
  expect(services.actor).toHaveBeenCalledTimes(4);
  expect(services.start).toHaveBeenCalledWith(db, startInput);
  expect(services.save).toHaveBeenCalledWith(db, saveInput);
  expect(services.end).toHaveBeenCalledWith(db, endInput);
  expect(services.read).toHaveBeenCalledTimes(3);
  expect(services.read).toHaveBeenCalledWith(db, playerFixture.attemptId);
});
