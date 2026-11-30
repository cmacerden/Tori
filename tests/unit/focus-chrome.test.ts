import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ObserverState } from "../../apps/extension/src/background/focus-observer";

const studentId = "a0310000-0000-4000-8000-000000000002";
const context = {
  studentId, activityId: "a0310000-0000-4000-8000-000000000021", connectionId: "a0310000-0000-4000-8000-000000000041",
  attemptId: "a0310000-0000-4000-8000-000000000051", monitoringSessionId: "a0310000-0000-4000-8000-000000000052",
};
const session: Record<string, unknown> = {};
const local: Record<string, unknown> = {};
let focused: boolean;
let windowState: "normal" | "minimized";
let activeId: number;
let tabs: { id: number; active: boolean }[];
let listeners: Record<string, (...args: never[]) => void>;
let observer: ReturnType<typeof import("../../apps/extension/src/background/focus-chrome")["startFocusObserver"]>;
let startObserver: typeof import("../../apps/extension/src/background/focus-chrome")["startFocusObserver"];
const state = () => local.observer as ObserverState;
const kinds = () => state().observations.map(item => item.kind);
const makeBinding = (active = true) => ({
  credential: {
    studentId, activityId: context.activityId, connectionId: context.connectionId,
    readinessId: "a0310000-0000-4000-8000-000000000042", credential: "cd".repeat(32),
    protocolVersion: 1, extensionVersion: "0.1.0", expiresAt: "2099-01-01T00:00:00Z",
  },
  tabId: 8, windowId: 3,
  active: active ? { attemptId: context.attemptId, monitoringSessionId: context.monitoringSessionId } : null,
});
const area = (data: Record<string, unknown>) => ({
  get: vi.fn(async (key: string) => structuredClone({ [key]: data[key] })),
  set: vi.fn(async (value: Record<string, unknown>) => { Object.assign(data, structuredClone(value)); }),
  remove: vi.fn(async (key: string) => { delete data[key]; }),
});

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date", "performance", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));
  for (const key of Object.keys(session)) delete session[key];
  for (const key of Object.keys(local)) delete local[key];
  focused = true; windowState = "normal"; activeId = 8; tabs = [{ id: 8, active: true }, { id: 9, active: false }];
  listeners = {};
  const event = (key: string) => ({ addListener: vi.fn(listener => { listeners[key] = listener; }) });
  vi.stubGlobal("chrome", {
    runtime: { getURL: (path: string) => `chrome-extension://micnaegjnmkjgfgfamcnbhiakoibppba/${path}` },
    storage: { session: area(session), local: area(local) },
    tabs: {
      query: vi.fn(async () => tabs.map(tab => ({ ...tab, active: tab.id === activeId }))),
      onActivated: event("tab"), onRemoved: event("tab-closed"),
    },
    windows: {
      WINDOW_ID_NONE: -1, getAll: vi.fn(async () => [{ id: 3, state: windowState, focused }]),
      onFocusChanged: event("focus"), onBoundsChanged: event("bounds"), onRemoved: event("window-closed"),
    },
    notifications: { getPermissionLevel: vi.fn(async () => "granted"), create: vi.fn(async () => "notification") },
    action: { setBadgeText: vi.fn(async () => undefined) },
  });
  startObserver = (await import("../../apps/extension/src/background/focus-chrome")).startFocusObserver;
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const start = async (active = true) => {
  session.binding = makeBinding(active);
  observer = startObserver(Promise.resolve());
  await observer.refresh();
};

it("registers all wake listeners synchronously, and records nothing for readiness", async () => {
  let trust!: () => void;
  observer = startObserver(new Promise<void>(resolve => { trust = resolve; }));
  expect(Object.keys(listeners).sort()).toEqual(["bounds", "focus", "tab", "tab-closed", "window-closed"]);
  session.binding = makeBinding(false);
  trust();
  await observer.refresh();
  activeId = 9;
  await observer.refresh();
  expect(local.observer).toBeUndefined();
  expect(chrome.notifications.create).not.toHaveBeenCalled();
});

it("persists authenticated context before notification and escalates once with real elapsed time", async () => {
  await start();
  activeId = 9;
  vi.mocked(chrome.notifications.create).mockImplementation(async () => {
    expect(kinds()).toEqual(["departure", "warning"]);
    expect(state().observations[1].warning).toBe("attempted");
    return "notification";
  });
  await observer.refresh();
  expect(state().context).toEqual(context);
  expect(state().observations[0]).toMatchObject({ ...context, kind: "departure" });
  expect(JSON.stringify(local)).not.toContain("cd".repeat(32));
  await vi.advanceTimersByTimeAsync(4_999);
  expect(kinds()).not.toContain("critical");
  await vi.advanceTimersByTimeAsync(1);
  expect(kinds().filter(kind => kind === "critical")).toHaveLength(1);
  focused = false;
  await observer.refresh();
  focused = true; // Window regains focus, but wrong tab remains selected.
  await observer.refresh();
  expect(kinds()).not.toContain("return");
  activeId = 8;
  await observer.refresh();
  expect(kinds().at(-1)).toBe("return");
  expect(chrome.notifications.create).toHaveBeenCalledTimes(1);
});

it("notification-denied and notification-failed outcomes are recorded, never claimed seen", async () => {
  await start();
  vi.mocked(chrome.notifications.getPermissionLevel).mockResolvedValue("denied");
  activeId = 9;
  await observer.refresh();
  expect(state().observations.at(-1)?.warning).toBe("denied");
  expect(chrome.notifications.create).not.toHaveBeenCalled();
  activeId = 8; await observer.refresh();
  activeId = 9;
  vi.mocked(chrome.notifications.getPermissionLevel).mockResolvedValue("granted");
  vi.mocked(chrome.notifications.create).mockRejectedValue(new Error("suppressed"));
  await observer.refresh();
  expect(state().observations.at(-1)?.warning).toBe("failed");
});

it("retains observations across worker restart without inventing elapsed coverage", async () => {
  await start();
  activeId = 9;
  await observer.refresh();
  const departureId = state().departure?.id;
  expect(departureId).toBeDefined();
  const wakeAt = state().last.wall + 10_000;
  // clearAllTimers resets the fake clock; don't derive wake time from that reset date.
  vi.clearAllTimers();
  vi.setSystemTime(wakeAt);
  observer = startObserver(Promise.resolve());
  activeId = 8;
  await observer.refresh();
  expect(state().observations.some(item => item.departureId === departureId)).toBe(true);
  expect(kinds()).toContain("coverage-interrupted");
  expect(kinds()).not.toContain("critical");
  expect(kinds()).not.toContain("return");
  expect(state().observations.at(-1)).toMatchObject({ recovered: true, durationMs: null });
});

it("stops observation after forgetting, and serialized work cannot restore cleared data", async () => {
  await start();
  activeId = 9;
  const { forgetPairing, serializeExtensionWork } = await import("../../apps/extension/src/background/pairing");
  const observe = observer.refresh();
  const forget = serializeExtensionWork(forgetPairing);
  await Promise.all([observe, forget]);
  await vi.advanceTimersByTimeAsync(6_000);
  expect(local.observer).toBeUndefined();
  expect(session.binding).toBeUndefined();
});

it("preserves unacknowledged data, but collects nothing without an active non-expired credential", async () => {
  await start();
  activeId = 9; await observer.refresh();
  const previous = structuredClone(local.observer);
  delete session.binding;
  await observer.refresh();
  expect(local.observer).toEqual(previous);
  session.binding = { ...makeBinding(), credential: { ...makeBinding().credential, expiresAt: "2026-11-25T11:59:59Z" } };
  await observer.refresh();
  expect(local.observer).toEqual(previous);
});

it("storage failure does not dispatch a warning and sets the failure badge", async () => {
  await start();
  activeId = 9;
  vi.mocked(chrome.storage.local.set).mockRejectedValue(new Error("disk full"));
  await expect(observer.refresh()).rejects.toThrow("disk full");
  expect(chrome.notifications.create).not.toHaveBeenCalled();
  expect(chrome.action.setBadgeText).toHaveBeenLastCalledWith({ text: "!" });
});

it("expires local observations after 24 hours without requiring a new active attempt", async () => {
  await start();
  delete session.binding;
  vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1_000 + 1);
  await observer.refresh();
  expect(local.observer).toBeUndefined();
});

it("prunes expired individual records even when newer observations remain and capability is gone", async () => {
  await start();
  activeId = 9; await observer.refresh();
  state().observations[0].observedAt = new Date(Date.now() - 24 * 60 * 60 * 1_000 - 1).toISOString();
  delete session.binding;
  await observer.refresh();
  expect(state().observations.map(item => item.kind)).not.toContain("departure");
  expect(state().observations.length).toBeGreaterThan(0);
});

it("switching to a different attempt preserves this student's prior unsent events without rebinding them", async () => {
  await start();
  activeId = 9; await observer.refresh();
  const oldEvents = structuredClone(state().observations);
  const binding = makeBinding();
  binding.active!.attemptId = "a0310000-0000-4000-8000-000000000061";
  session.binding = binding;
  activeId = 8;
  await observer.refresh();
  expect(state().context.attemptId).toBe(binding.active!.attemptId);
  expect(state().observations).toEqual(oldEvents);
});

it("settles WINDOW_ID_NONE without moving the departure time", async () => {
  await start();
  focused = false;
  await observer.refresh({ kind: "focus", windowId: -1 });
  expect(state().departure).toBeNull();
  await vi.advanceTimersByTimeAsync(249);
  expect(state().departure).toBeNull();
  await vi.advanceTimersByTimeAsync(1);
  expect(state().departure?.at.wall).toBe(new Date("2026-11-25T12:00:00Z").getTime());
});

it("records minimize/restore through bounds changes even without a focus-change event", async () => {
  await start();
  windowState = "minimized";
  listeners.bounds();
  await observer.refresh();
  await vi.advanceTimersByTimeAsync(6_000);
  windowState = "normal";
  listeners.bounds();
  await observer.refresh();
  expect(kinds().filter(kind => kind === "departure")).toHaveLength(1);
  expect(kinds().filter(kind => kind === "critical")).toHaveLength(1);
  expect(kinds().filter(kind => kind === "return")).toHaveLength(1);
  expect(state().observations.at(-1)?.durationMs).toBe(6_000);
});

it("does not infer tab closure from a missing target (it may have moved windows)", async () => {
  await start();
  tabs = [{ id: 9, active: true }]; activeId = 9;
  await observer.refresh();
  expect(state().departure?.signals).toEqual(["tab-switched"]);
  await observer.refresh({ kind: "tab-closed", tabId: 8 });
  expect(state().departure?.signals).toEqual(["tab-switched", "tab-closed"]);
});

it("focus samples do not hide the delivery failure badge", async () => {
  await start();
  session.delivery = { connectionId: context.connectionId, failures: 1, blocked: false, nextAt: Date.now() + 1_000 };
  activeId = 9;
  await observer.refresh();
  expect(chrome.action.setBadgeText).toHaveBeenLastCalledWith({ text: "!" });
  session.delivery = { connectionId: context.connectionId, failures: 0, blocked: false, nextAt: Date.now() + 10_000 };
  await observer.refresh();
  expect(chrome.action.setBadgeText).toHaveBeenLastCalledWith({ text: "" });
});
