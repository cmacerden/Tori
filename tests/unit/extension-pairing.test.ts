import { beforeEach, expect, it, vi } from "vitest";

const extensionId = "micnaegjnmkjgfgfamcnbhiakoibppba";
const origin = "http://127.0.0.1:3000";
const studentId = "a0310000-0000-4000-8000-000000000002";
const activityId = "a0310000-0000-4000-8000-000000000021";
const classId = "a0310000-0000-4000-8000-000000000011";
const readinessId = "a0310000-0000-4000-8000-000000000042";
const connectionId = "a0310000-0000-4000-8000-000000000041";
const version = { protocolVersion: 1, extensionVersion: "0.1.0" };
const expiresAt = "2026-11-25T12:00:00Z";
const challenge = { challenge: "ab".repeat(32), studentId, classId, activityId, expiresAt, ...version };
const credential = { credential: "cd".repeat(32), studentId, activityId, connectionId, readinessId, expiresAt, ...version };
const sender = {
  id: extensionId, origin, url: origin + "/student/extension", frameId: 0,
  tab: { id: 8, windowId: 3 },
} as chrome.runtime.MessageSender;
const request = (command: unknown) => ({ channel: "tori:request", requestId: "a0310000-0000-4000-8000-000000000061", protocolVersion: 1, command });
const storage: Record<string, unknown> = {};
const local: Record<string, unknown> = {};
const fetchMock = vi.fn();
let handle: typeof import("../../apps/extension/src/background/pairing")["handleExtensionRequest"];

beforeEach(async () => {
  vi.resetModules();
  fetchMock.mockReset();
  for (const key of Object.keys(storage)) delete storage[key];
  for (const key of Object.keys(local)) delete local[key];
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("chrome", {
    runtime: { id: extensionId, getURL: (path: string) => `chrome-extension://${extensionId}/${path}` },
    storage: { session: {
      get: vi.fn(async (key: string) => ({ [key]: storage[key] })),
      set: vi.fn(async (value: Record<string, unknown>) => { Object.assign(storage, value); }),
      remove: vi.fn(async (key: string) => { delete storage[key]; }),
    }, local: {
      get: vi.fn(async (key: string) => ({ [key]: local[key] })),
      remove: vi.fn(async (key: string) => { delete local[key]; }),
    } },
  });
  handle = (await import("../../apps/extension/src/background/pairing")).handleExtensionRequest;
});

const pair = async () => {
  fetchMock.mockResolvedValueOnce(Response.json(credential));
  return handle(request({ type: "pair", challenge }), sender);
};

it("rejects wrong origin/port, foreign extension IDs, frames and foreign-page messages before network/storage", async () => {
  for (const override of [
    { origin: "https://foreign.example" }, { url: "https://foreign.example/student/extension" },
    { origin: "http://127.0.0.1:3001", url: "http://127.0.0.1:3001/student/extension" },
    { id: "a".repeat(32) }, { frameId: 1 }, { tab: undefined }, { url: origin + "/login" },
  ]) await expect(handle(request({ type: "pair", challenge }), { ...sender, ...override } as chrome.runtime.MessageSender)).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(chrome.storage.session.set).not.toHaveBeenCalled();
});

it("rejects unsupported versions, extra fields and client-chosen destinations", async () => {
  for (const command of [
    { type: "pair", challenge: { ...challenge, extensionVersion: "0.0.1" } },
    { type: "pair", challenge, url: "https://foreign.example" },
    { type: "pair", challenge: { ...challenge, role: "student" } },
  ]) await expect(handle(request(command), sender)).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("pairs only a matching class/activity on the canonical player page", async () => {
  const playerSender = { ...sender, url: `${origin}/student/classes/${classId}/activities/${activityId}` };
  fetchMock.mockResolvedValueOnce(Response.json(credential));
  expect(await handle(request({ type: "pair", challenge }), playerSender)).toMatchObject({ state: "ready" });
  const calls = fetchMock.mock.calls.length;
  for (const url of [
    `${origin}/student/classes/${classId}/activities/a0310000-0000-4000-8000-000000000099`,
    `${origin}/student/classes/a0310000-0000-4000-8000-000000000099/activities/${activityId}`,
    `${origin}/student/classes/not-a-uuid/activities/${activityId}`,
    `${origin}/student/attempts/a0310000-0000-4000-8000-000000000051`,
  ]) await expect(handle(request({ type: "pair", challenge }), { ...sender, url })).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(calls);
});

it("stores a scoped token only in trusted session storage and never returns it to the page", async () => {
  const result = await pair();
  expect(storage.binding).toMatchObject({ credential, tabId: 8, windowId: 3 });
  expect(result).toMatchObject({ extensionId, state: "ready", readinessId, activityId });
  expect(JSON.stringify(result)).not.toContain(credential.credential);
  expect(JSON.stringify(result)).not.toContain(challenge.challenge);
  expect(fetchMock).toHaveBeenCalledWith(origin + "/api/monitoring/connection", expect.objectContaining({
    credentials: "omit", redirect: "error", cache: "no-store",
  }));
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(body).toEqual({ challenge: challenge.challenge, studentId, activityId, ...version });
});

it("binds only a server response matching the requested student/activity", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ ...credential, studentId: "a0310000-0000-4000-8000-000000000003" }));
  await expect(handle(request({ type: "pair", challenge }), sender)).rejects.toThrow();
  expect(storage.binding).toBeUndefined();
});

it("requires same-account, same-tab contact and rejects mismatched server bindings", async () => {
  await pair();
  expect(await handle(request({ type: "status", studentId }), { ...sender, tab: { id: 9, windowId: 3 } } as chrome.runtime.MessageSender)).toMatchObject({ state: "unpaired" });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fetchMock.mockResolvedValueOnce(Response.json({
    ...credential, credential: undefined, state: "active",
    attemptId: "a0310000-0000-4000-8000-000000000051", monitoringSessionId: "a0310000-0000-4000-8000-000000000052",
  }));
  expect(await handle(request({ type: "status", studentId }), sender)).toMatchObject({ state: "active", readinessId });
  expect(storage.binding).toMatchObject({ active: {
    attemptId: "a0310000-0000-4000-8000-000000000051", monitoringSessionId: "a0310000-0000-4000-8000-000000000052",
  } });
  expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe(`Bearer ${credential.credential}`);
  fetchMock.mockResolvedValueOnce(Response.json({
    ...credential, credential: undefined, state: "ready", attemptId: null, monitoringSessionId: null,
    readinessId: "a0310000-0000-4000-8000-000000000099",
  }));
  await expect(handle(request({ type: "status", studentId }), sender)).rejects.toThrow();
  expect(storage.binding).toBeUndefined();
});

it("keeps credentials during transport failure but clears them after server rejection", async () => {
  await pair();
  fetchMock.mockRejectedValueOnce(new Error("offline"));
  await expect(handle(request({ type: "status", studentId }), sender)).rejects.toThrow();
  expect(storage.binding).toBeDefined();
  fetchMock.mockResolvedValueOnce(Response.json({ error: "ended or expired" }, { status: 403 }));
  await expect(handle(request({ type: "status", studentId }), sender)).rejects.toThrow();
  expect(storage.binding).toBeUndefined();
});

it("clears a previous account on identify and permits clear from the login page", async () => {
  await pair();
  local.observer = { context: { studentId }, observations: ["synthetic"] };
  await handle(request({ type: "identify", studentId: "a0310000-0000-4000-8000-000000000003" }), sender);
  expect(storage.binding).toBeUndefined();
  expect(local.observer).toBeUndefined();
  await pair();
  await handle(request({ type: "clear" }), { ...sender, url: origin + "/login" });
  expect(storage.binding).toBeUndefined();
});

it("allows only the extension's own popup to inspect or forget pairing", async () => {
  const popup = { id: extensionId, url: `chrome-extension://${extensionId}/popup.html` };
  expect(await handle({ type: "popup-status" }, popup)).toMatchObject({ state: "unpaired" });
  await expect(handle({ type: "popup-status" }, sender)).rejects.toThrow();
  await pair();
  local.observer = { context: { studentId }, observations: ["synthetic"] };
  expect(await handle({ type: "popup-clear" }, popup)).toMatchObject({ state: "unpaired" });
  expect(storage.binding).toBeUndefined();
  expect(local.observer).toBeUndefined();
});

it("retains this student's queue on re-pair, but removes another student's queue", async () => {
  local.observer = { context: { studentId }, observations: ["synthetic"] };
  await pair();
  expect(local.observer).toBeDefined();
  local.observer = { context: { studentId: "a0310000-0000-4000-8000-000000000003" } };
  await pair();
  expect(local.observer).toBeUndefined();
});

it("clears another account's journal on identify even after browser exit removed the capability", async () => {
  local.observer = { context: { studentId }, observations: ["synthetic"] };
  await handle(request({ type: "identify", studentId: "a0310000-0000-4000-8000-000000000003" }), sender);
  expect(local.observer).toBeUndefined();
  expect(storage.binding).toBeUndefined();
});

it("serializes in-flight pairing and logout so a late response cannot restore a forgotten token", async () => {
  let respond!: (response: Response) => void;
  fetchMock.mockReturnValueOnce(new Promise<Response>(resolve => { respond = resolve; }));
  const pairing = handle(request({ type: "pair", challenge }), sender);
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const clear = handle(request({ type: "clear" }), sender);
  respond(Response.json(credential));
  await Promise.all([pairing, clear]);
  expect(storage.binding).toBeUndefined();
});

it("recovery proposes only a hash and requires the same student, attempt, and setup tab", async () => {
  const { initialState, interrupt } = await import("../../apps/extension/src/background/focus-observer");
  const attemptId = "a0310000-0000-4000-8000-000000000051";
  const monitoringSessionId = "a0310000-0000-4000-8000-000000000052";
  const clock = { wall: Date.now(), mono: 0 };
  local.observer = interrupt(initialState({ studentId, activityId, connectionId, attemptId, monitoringSessionId }, 8, 3, clock), clock, false);
  const result = await handle(request({ type: "prepare-recovery", studentId }), sender);
  const proposal = result.recoveryProposal!;
  const secret = (storage.recoveryOffer as { credential: string }).credential;
  const digest = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))).toString("hex");
  expect(proposal).toEqual({ grantId: expect.any(String), secretHash: digest, attemptIds: [attemptId] });
  expect(JSON.stringify(result)).not.toContain(secret);
  const grant = {
    studentId, activityId, attemptId, monitoringSessionId, connectionId: proposal.grantId,
    endedAt: new Date(clock.wall).toISOString(), expiresAt: new Date(clock.wall + 60_000).toISOString(),
  };
  await expect(handle(request({ type: "recover", grant: { ...grant, studentId: classId } }), sender)).rejects.toThrow();
  await expect(handle(request({ type: "recover", grant }), { ...sender, tab: { id: 9, windowId: 3 } } as chrome.runtime.MessageSender)).rejects.toThrow();
  expect(storage.recovery).toBeUndefined();
  await handle(request({ type: "recover", grant }), sender);
  expect(storage.recovery).toEqual({ ...grant, credential: secret });
  expect(storage.binding).toBeUndefined();
  await expect(handle(request({ type: "recover", grant }), sender)).rejects.toThrow();
  await handle(request({ type: "clear" }), sender);
  expect(storage.recovery).toBeUndefined();
  expect(local.observer).toBeUndefined();
});
