import { expect, it } from "vitest";
import {
  initialState, interrupt, observe, queueLimit, warningResult, type ObserverState,
} from "../../apps/extension/src/background/focus-observer";
import { monitoringObservationSchema } from "@tori/contracts";

const context = {
  studentId: "a0310000-0000-4000-8000-000000000002", activityId: "a0310000-0000-4000-8000-000000000021",
  attemptId: "a0310000-0000-4000-8000-000000000051", monitoringSessionId: "a0310000-0000-4000-8000-000000000052",
  connectionId: "a0310000-0000-4000-8000-000000000041",
};
const clock = (ms: number) => ({ wall: 100_000 + ms, mono: ms });
const start = () => initialState(context, 8, 3, clock(0));
const kinds = (state: ObserverState) => state.observations.map(event => event.kind);
const awayUntil = (ms: number) => {
  let state = observe(start(), ["tab-switched"], clock(0));
  for (let time = 1_000; time < ms; time += 1_000) state = observe(state, ["tab-switched"], clock(time));
  return observe(state, ["tab-switched"], clock(ms));
};

it("keeps a 4,999 ms departure brief and escalates exactly once at 5,000 ms", () => {
  const brief = observe(awayUntil(4_999), [], clock(4_999));
  expect(kinds(brief)).toEqual(["departure", "return"]);
  expect(brief.observations.at(-1)?.durationMs).toBe(4_999);
  expect(kinds(awayUntil(4_999.9))).not.toContain("critical");
  const critical = observe(awayUntil(5_000), [], clock(5_000));
  expect(kinds(critical)).toEqual(["departure", "critical", "return"]);
  expect(critical.observations[1].durationMs).toBe(5_000);
  expect(critical.observations[0].departureId).toBe(critical.observations[1].departureId);
  expect(kinds(observe(critical, [], clock(5_100)))).toEqual(kinds(critical));
});

it("merges overlapping signals and returns only when all signals clear", () => {
  let state = observe(start(), ["tab-switched"], clock(0));
  state = observe(state, ["window-blurred", "tab-switched"], clock(100));
  state = observe(state, ["tab-switched"], clock(200));
  expect(kinds(state)).toEqual(["departure"]);
  expect(state.departure?.signals).toEqual(["tab-switched", "window-blurred"]);
  state = observe(state, [], clock(300));
  expect(state.observations.at(-1)?.signals).toEqual(["tab-switched", "window-blurred"]);
  expect(state.observations.at(-1)?.durationMs).toBe(300);
});

it("settles ambiguous focus at 250 ms without resetting its original timestamp", () => {
  let state = observe(start(), ["window-blurred"], clock(0), true);
  state = observe(state, ["window-blurred"], clock(249), true);
  expect(state.departure).toBeNull();
  state = observe(state, ["window-blurred"], clock(250), true);
  expect(state.departure?.at).toEqual(clock(0));
  expect(state.observations[0]).toMatchObject({
    departureAt: new Date(clock(0).wall).toISOString(), observedAt: new Date(clock(250).wall).toISOString(), durationMs: 250,
  });
});

it("ignores transient ambiguous focus but retains definite brief departures", () => {
  const transient = observe(observe(start(), ["window-blurred"], clock(0), true), [], clock(100));
  expect(transient.observations).toEqual([]);
  const definite = observe(observe(start(), ["window-blurred"], clock(0)), [], clock(100));
  expect(kinds(definite)).toEqual(["departure", "return"]);
});

it("preserves the first ambiguous timestamp when a tab switch confirms departure", () => {
  let state = observe(start(), ["window-blurred"], clock(0), true);
  state = observe(state, ["tab-switched"], clock(100));
  expect(state.departure?.at).toEqual(clock(0));
});

it("records uncertainty, not a recovered critical duration, after worker suspension", () => {
  let state = observe(start(), ["window-blurred"], clock(0));
  const first = state.observations[0];
  state = interrupt(state, clock(10_000), true);
  state = observe(state, [], clock(10_000));
  expect(kinds(state)).toEqual(["departure", "coverage-interrupted"]);
  expect(state.observations[0]).toEqual(first);
  expect(state.observations[1]).toMatchObject({ durationMs: null, recovered: true });
});

it("late execution/sleep starts a fresh observed interval instead of escalating the old one", () => {
  let state = observe(start(), ["window-blurred"], clock(0));
  state = observe(state, ["window-blurred"], clock(6_000));
  expect(kinds(state)).toEqual(["departure", "coverage-interrupted", "departure"]);
  expect(state.departure?.at).toEqual(clock(6_000));
});

it("flags backwards and forwards wall-clock jumps without creating critical events", () => {
  for (const wall of [10_000, 999_999]) {
    const state = observe(observe(start(), ["tab-switched"], clock(0)), ["tab-switched"], { wall, mono: 1_000 });
    expect(kinds(state)).toEqual(["departure", "coverage-interrupted", "departure"]);
    expect(state.observations[1].clockAnomaly).toBe(true);
  }
});

it("bounds storage, counts dropped observations and keeps monotonic IDs/sequences", () => {
  let state = observe(start(), ["tab-switched"], clock(0));
  const event = state.observations[0];
  state = { ...state, sequence: queueLimit, observations: Array.from({ length: queueLimit }, (_, i) => ({ ...event, sequence: i + 1 })) };
  state = warningResult(state, clock(100), "attempted");
  expect(state.observations).toHaveLength(queueLimit);
  expect(state.droppedEvents).toBe(1);
  expect(state.overflow[0].report).toMatchObject({ ...context, evictedCount: 1 });
  expect(state.observations.at(-1)?.sequence).toBe(queueLimit + 1);
  expect(state.observations.at(-1)?.id).not.toBe(event.id);
  expect(new TextEncoder().encode(JSON.stringify(state)).byteLength).toBeLessThan(5 * 1024 * 1024);
});

it("counts evictions against the evicted record's original attempt and connection", () => {
  let state = observe(start(), ["tab-switched"], clock(0));
  const old = { ...state.observations[0], attemptId: crypto.randomUUID(), monitoringSessionId: crypto.randomUUID(), connectionId: crypto.randomUUID() };
  state = { ...state, sequence: queueLimit, observations: Array.from({ length: queueLimit }, (_, index) => ({
    ...old, id: crypto.randomUUID(), sequence: index + 1,
  })) };
  state = warningResult(state, clock(100), "attempted");
  const first = state.overflow[0].report;
  state = warningResult(state, clock(200), "accepted");
  expect(state.overflow.map(item => item.report)).toEqual([{ ...first, evictedCount: 2 }]);
  expect(first).toMatchObject({ attemptId: old.attemptId, monitoringSessionId: old.monitoringSessionId, connectionId: old.connectionId });
  expect(first.attemptId).not.toBe(context.attemptId);
});

it("rejects unbound observations, unrelated payloads, and unknown warning claims", () => {
  const event = observe(start(), ["tab-switched"], clock(0)).observations[0];
  for (const invalid of [{ ...event, attemptId: null }, { ...event, url: "https://example.com" }, { ...event, warning: "seen" }]) {
    expect(monitoringObservationSchema.safeParse(invalid).success).toBe(false);
  }
});
