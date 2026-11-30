import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { requestExtension } from "../../apps/web/src/features/attempts/extension-bridge";

const listeners = new Set<(event: unknown) => void>();
const origin = "http://127.0.0.1:3000";
const studentId = "a0310000-0000-4000-8000-000000000002";
const status = {
  extensionId: "micnaegjnmkjgfgfamcnbhiakoibppba", protocolVersion: 1, extensionVersion: "0.1.0",
  state: "unpaired", expiresAt: null, readinessId: null, activityId: null, attemptId: null,
};
let posted: { requestId: string };
let windowMock: object;
const emit = (data: unknown, overrides: object = {}) => {
  for (const listener of listeners) listener({ source: windowMock, origin, data, ...overrides });
};
beforeEach(() => {
  vi.useFakeTimers();
  listeners.clear();
  windowMock = {
    location: { origin },
    addEventListener: (_type: string, listener: (event: unknown) => void) => { listeners.add(listener); },
    removeEventListener: (_type: string, listener: (event: unknown) => void) => { listeners.delete(listener); },
    postMessage: vi.fn((data: { requestId: string }) => { posted = data; }),
  };
  vi.stubGlobal("window", windowMock);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("accepts only a same-window, same-origin, correlated, strictly safe reply", async () => {
  const result = requestExtension({ type: "status", studentId });
  const reply = { channel: "tori:response", requestId: posted.requestId, protocolVersion: 1, ok: true, status };
  emit(reply, { origin: "https://foreign.example" });
  emit(reply, { source: {} });
  emit({ ...reply, requestId: "a0310000-0000-4000-8000-000000000099" });
  emit({ ...reply, status: { ...status, credential: "must not cross the bridge" } });
  expect(listeners.size).toBe(1);
  emit(reply);
  await expect(result).resolves.toEqual(status);
  expect(listeners.size).toBe(0);
});

it("times out a missing extension without leaving a message listener behind", async () => {
  const result = requestExtension({ type: "status", studentId }, 100);
  const failed = expect(result).rejects.toThrow("Install or reload");
  await vi.advanceTimersByTimeAsync(100);
  await failed;
  expect(listeners.size).toBe(0);
});

it("cleans up when the extension rejects pairing", async () => {
  const result = requestExtension({ type: "clear" });
  emit({ channel: "tori:response", requestId: posted.requestId, protocolVersion: 1, ok: false, message: "Pair again." });
  await expect(result).rejects.toThrow("Pair again.");
  expect(listeners.size).toBe(0);
});
