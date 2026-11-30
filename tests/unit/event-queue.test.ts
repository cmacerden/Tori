import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ObserverState } from "../../apps/extension/src/background/focus-observer";
import type { Binding } from "../../apps/extension/src/background/pairing";

const id = (n: number) => `a0330000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const version = { protocolVersion: 1, extensionVersion: "0.1.0" };
const session: Record<string, unknown> = {};
const local: Record<string, unknown> = {};
const fetchMock = vi.fn();
let startDelivery: typeof import("../../apps/extension/src/background/event-queue")["startEventDelivery"];
let delivery: ReturnType<typeof startDelivery>;
let pairing: typeof import("../../apps/extension/src/background/pairing");
let observer: typeof import("../../apps/extension/src/background/focus-observer");
const binding = (): Binding => ({
  credential: {
    ...version, connectionId: id(1), readinessId: id(2), studentId: id(3), activityId: id(4),
    credential: "ab".repeat(32), expiresAt: "2099-01-01T00:00:00Z",
  },
  tabId: 8, windowId: 3, active: { attemptId: id(5), monitoringSessionId: id(6) },
});
const journal = () => local.observer as ObserverState;
const area = (data: Record<string, unknown>) => ({
  get: vi.fn(async (key: string) => structuredClone({ [key]: data[key] })),
  set: vi.fn(async (value: Record<string, unknown>) => { Object.assign(data, structuredClone(value)); }),
  remove: vi.fn(async (key: string) => { delete data[key]; }),
});
const bodyAt = (n = 0) => JSON.parse(fetchMock.mock.calls[n][1].body);
const ack = (body: ReturnType<typeof bodyAt>) => Response.json({
  connectionId: body.connectionId, acceptedIds: body.events.map((event: { id: string }) => event.id),
  ...(body.overflow && { acceptedOverflow: { id: body.overflow.id, evictedCount: body.overflow.evictedCount } }),
});
const contact = () => {
  const credential = Object.fromEntries(Object.entries(binding().credential).filter(([key]) => key !== "credential"));
  return Response.json({ ...credential, state: "active", ...binding().active });
};
const settle = () => pairing.serializeExtensionWork(async () => undefined);

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(new Date("2026-11-27T12:00:00Z"));
  for (const key of Object.keys(session)) delete session[key];
  for (const key of Object.keys(local)) delete local[key];
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("chrome", {
    storage: { session: area(session), local: area(local) },
    action: { setBadgeText: vi.fn(async () => undefined) },
  });
  pairing = await import("../../apps/extension/src/background/pairing");
  observer = await import("../../apps/extension/src/background/focus-observer");
  startDelivery = (await import("../../apps/extension/src/background/event-queue")).startEventDelivery;
  session.binding = binding();
  local.observer = observer.observe(observer.initialState({
    studentId: id(3), activityId: id(4), connectionId: id(1), ...binding().active!,
  }, 8, 3, { wall: Date.now(), mono: 0 }), ["tab-switched"], { wall: Date.now(), mono: 0 });
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const start = async () => {
  delivery = startDelivery(Promise.resolve());
  await delivery.refresh();
};

it("does no automatic networking for provisional, expired or missing bindings", async () => {
  for (const value of [undefined, { ...binding(), active: null }, {
    ...binding(), credential: { ...binding().credential, expiresAt: "2026-11-27T11:59:00Z" },
  }]) {
    session.binding = value;
    await start();
  }
  expect(fetchMock).not.toHaveBeenCalled();
  expect(journal().observations).toHaveLength(1);
});

it("uploads persisted records to the fixed origin without cookies and deletes only exact-acked IDs", async () => {
  fetchMock.mockImplementation(async (_url, options) => ack(JSON.parse(options.body)));
  await start();
  expect(fetchMock).toHaveBeenCalledWith("http://127.0.0.1:3000/api/monitoring/events", expect.objectContaining({
    credentials: "omit", redirect: "error", cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${binding().credential.credential}` },
  }));
  expect(bodyAt()).toMatchObject({ ...version, connectionId: id(1), events: [{ kind: "departure" }] });
  expect(journal().observations).toEqual([]);
  expect(journal().sequence).toBe(1);
  expect(JSON.stringify(local)).not.toContain(binding().credential.credential);
});

it("renews near expiry without draining the queue or changing the bearer or attempt", async () => {
  const originalExpiry = Date.now() + 5_000;
  const renewedExpiry = new Date(Date.now() + 15 * 60_000).toISOString();
  const current = binding();
  current.credential.expiresAt = new Date(originalExpiry).toISOString();
  session.binding = current;
  const safe = Object.fromEntries(Object.entries(current.credential).filter(([key]) => key !== "credential"));
  fetchMock.mockImplementation(async (url, options) => url.endsWith("/events") ? ack(JSON.parse(options.body)) :
    Response.json({ ...safe, expiresAt: renewedExpiry, state: "active", ...current.active }));
  await start();
  expect(fetchMock.mock.calls[0][0]).toMatch(/\/contact$/);
  expect(bodyAt()).toEqual({ ...version, connectionId: id(1) });
  expect(journal().observations).toHaveLength(1);
  expect(session.binding).toEqual({ ...current, credential: { ...current.credential, expiresAt: renewedExpiry } });
  await vi.advanceTimersByTimeAsync(10_000);
  expect(Date.now()).toBeGreaterThan(originalExpiry);
  expect(fetchMock.mock.calls[1][0]).toMatch(/\/events$/);
  expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe(`Bearer ${current.credential.credential}`);
  expect(journal().observations).toEqual([]);
});

it("retries a temporary renewal failure without clearing the binding or journal", async () => {
  const current = binding();
  current.credential.expiresAt = new Date(Date.now() + 45_000).toISOString();
  session.binding = current;
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(contact());
  await start();
  expect(session.binding).toEqual(current);
  expect(journal().observations).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1_500);
  expect(fetchMock.mock.calls.map(call => call[0])).toEqual(Array(2).fill("http://127.0.0.1:3000/api/monitoring/contact"));
  expect(session.binding).toEqual(binding());
});

it("a late contact response cannot shorten an expiry stored by another confirmed contact", async () => {
  const current = binding();
  const earlier = new Date(Date.now() + 45_000).toISOString();
  current.credential.expiresAt = earlier;
  session.binding = current;
  let respond!: (response: Response) => void;
  fetchMock.mockReturnValueOnce(new Promise<Response>(resolve => { respond = resolve; }));
  delivery = startDelivery(Promise.resolve());
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  await pairing.serializeExtensionWork(async () => { session.binding = binding(); });
  respond(Response.json({ ...(await contact().json()), expiresAt: earlier }));
  await delivery.refresh();
  expect(session.binding).toEqual(binding());
});

it("retries a lost acknowledgement using the same IDs, then contacts every ten seconds when empty", async () => {
  fetchMock.mockRejectedValueOnce(new Error("lost ack"));
  await start();
  const original = bodyAt();
  expect(journal().observations).toHaveLength(1);
  fetchMock.mockImplementation(async (url, options) => url.endsWith("/events") ? ack(JSON.parse(options.body)) : contact());
  await vi.advanceTimersByTimeAsync(1_500);
  expect(bodyAt(1)).toEqual(original);
  expect(journal().observations).toEqual([]);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(fetchMock.mock.calls.at(-1)?.[0]).toBe("http://127.0.0.1:3000/api/monitoring/contact");
});

it("does not hold the observation/logout lock during fetch or erase events added in flight", async () => {
  let respond!: (response: Response) => void;
  fetchMock.mockReturnValueOnce(new Promise<Response>(resolve => { respond = resolve; }));
  delivery = startDelivery(Promise.resolve());
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  await pairing.serializeExtensionWork(async () => {
    local.observer = observer.warningResult(journal(), { wall: Date.now(), mono: 1 }, "attempted");
  });
  const laterId = journal().observations[1].id;
  respond(ack(bodyAt()));
  await delivery.refresh();
  expect(journal().observations.map(event => event.id)).toEqual([laterId]);
});

it("a late successful response cannot undo logout or overwrite a newer account", async () => {
  let respond!: (response: Response) => void;
  fetchMock.mockReturnValueOnce(new Promise<Response>(resolve => { respond = resolve; }));
  delivery = startDelivery(Promise.resolve());
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  await pairing.serializeExtensionWork(pairing.forgetPairing);
  respond(ack(bodyAt()));
  await delivery.refresh();
  expect(session).toEqual({});
  expect(local).toEqual({});
});

it("a late denied response cannot revoke a fresh re-pair", async () => {
  let respond!: (response: Response) => void;
  fetchMock.mockReturnValueOnce(new Promise<Response>(resolve => { respond = resolve; }));
  delivery = startDelivery(Promise.resolve());
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const next = { ...binding(), credential: { ...binding().credential, connectionId: id(9) } };
  await pairing.serializeExtensionWork(async () => { session.binding = next; });
  respond(new Response(null, { status: 403 }));
  await delivery.refresh();
  expect(session.binding).toEqual(next);
  expect(journal().observations).toHaveLength(1);
});

it.each(["partial", "duplicate", "foreign"])("retains the entire batch on a %s acknowledgement", async kind => {
  local.observer = observer.warningResult(journal(), { wall: Date.now(), mono: 1 }, "attempted");
  const ids = journal().observations.map(event => event.id);
  fetchMock.mockResolvedValueOnce(Response.json({
    connectionId: kind === "foreign" ? id(99) : id(1),
    acceptedIds: kind === "partial" ? [ids[0]] : kind === "duplicate" ? [ids[0], ids[0]] : ids,
  }));
  await start();
  expect(journal().observations.map(event => event.id)).toEqual(ids);
});

it("honors rate limiting and persists backoff across worker restarts", async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "60" } }));
  await start();
  const restartAt = Date.now();
  vi.clearAllTimers();
  vi.setSystemTime(restartAt);
  // Same Chrome session: a newly evaluated worker reuses persisted scheduling.
  delivery = startDelivery(Promise.resolve());
  await delivery.refresh();
  await vi.advanceTimersByTimeAsync(59_999);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fetchMock.mockImplementation(async (_url, options) => ack(JSON.parse(options.body)));
  await vi.advanceTimersByTimeAsync(1);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("denial stops delivery but preserves the journal for authenticated recovery", async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await start();
  expect(session.binding).toBeUndefined();
  expect(journal().observations).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("invalid or conflicting batches pause upload rather than discard records; contact can continue", async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 409 }));
  await start();
  expect(journal().observations).toHaveLength(1);
  expect(chrome.action.setBadgeText).toHaveBeenLastCalledWith({ text: "!" });
  fetchMock.mockResolvedValueOnce(contact());
  await vi.advanceTimersByTimeAsync(10_000);
  expect(fetchMock.mock.calls[1][0]).toBe("http://127.0.0.1:3000/api/monitoring/contact");
  expect(journal().observations).toHaveLength(1);
});

it("sends only this active attempt, including prior-connection events, in bounded batches", async () => {
  const first = journal().observations[0];
  local.observer = { ...journal(), observations: Array.from({ length: 160 }, (_, i) => ({
    ...first, id: id(100 + i), sequence: i + 1,
  })) };
  journal().observations.unshift({ ...first, id: id(500), attemptId: id(999) });
  session.binding = { ...binding(), credential: { ...binding().credential, connectionId: id(9) } };
  fetchMock.mockImplementation(async (_url, options) => ack(JSON.parse(options.body)));
  await start();
  expect(bodyAt().events.length).toBeLessThanOrEqual(100);
  expect(new TextEncoder().encode(JSON.stringify(bodyAt())).byteLength).toBeLessThanOrEqual(65_536);
  expect(bodyAt().events.every((event: { connectionId: string; attemptId: string }) =>
    event.connectionId === id(1) && event.attemptId === id(5))).toBe(true);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(journal().observations).toEqual([expect.objectContaining({ attemptId: id(999) })]);
  await settle();
});

it("never silently drops a stored invalid record and keeps observation independent of the error", async () => {
  journal().observations[0].kind = "critical";
  journal().observations[0].durationMs = 4_999;
  fetchMock.mockResolvedValueOnce(contact());
  await start();
  expect(fetchMock.mock.calls[0][0]).toBe("http://127.0.0.1:3000/api/monitoring/contact");
  expect(journal().observations).toHaveLength(1);
  expect(chrome.action.setBadgeText).toHaveBeenLastCalledWith({ text: "!" });
});

it("a malformed heartbeat binding cannot replace the current attempt", async () => {
  journal().observations = [];
  fetchMock.mockResolvedValueOnce(Response.json({
    ...Object.fromEntries(Object.entries(binding().credential).filter(([key]) => key !== "credential")),
    state: "active", attemptId: id(999), monitoringSessionId: id(6),
  }));
  await start();
  expect(session.binding).toBeUndefined();
});

it("expired records are not uploaded and storage failure cannot start a fast retry loop", async () => {
  journal().observations[0].observedAt = "2026-11-25T12:00:00Z";
  fetchMock.mockResolvedValueOnce(contact());
  await start();
  expect(fetchMock.mock.calls[0][0]).toBe("http://127.0.0.1:3000/api/monitoring/contact");
  vi.mocked(chrome.storage.session.set).mockRejectedValue(new Error("storage unavailable"));
  await vi.advanceTimersByTimeAsync(10_000);
  const calls = vi.mocked(chrome.storage.session.set).mock.calls.length;
  await vi.advanceTimersByTimeAsync(9_999);
  expect(chrome.storage.session.set).toHaveBeenCalledTimes(calls);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("a backwards clock jump cannot postpone transport for hours", async () => {
  fetchMock.mockImplementation(async (url, options) => url.endsWith("/events") ? ack(JSON.parse(options.body)) : contact());
  await start();
  vi.setSystemTime(Date.now() - 60 * 60_000);
  await delivery.refresh();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("sends only in-scope overflow, keeps a newer count during a request, and clears only its exact ack", async () => {
  const { studentId, activityId, attemptId, monitoringSessionId, connectionId } = journal().context;
  const report = { studentId, activityId, attemptId, monitoringSessionId, connectionId, id: id(700), evictedCount: 2 };
  const old = { report: { ...report, id: id(701), attemptId: id(999) }, updatedAt: Date.now() };
  local.observer = { ...journal(), observations: [], overflow: [old, { report, updatedAt: Date.now() }] };
  let respond!: (response: Response) => void;
  fetchMock.mockReturnValueOnce(new Promise<Response>(resolve => { respond = resolve; }));
  delivery = startDelivery(Promise.resolve());
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  expect(bodyAt()).toEqual({ ...version, connectionId, events: [], overflow: report });
  journal().overflow[1].report = { ...report, evictedCount: 3 };
  respond(ack(bodyAt()));
  await delivery.refresh();
  expect(journal().overflow.map(item => item.report.evictedCount)).toEqual([2, 3]);
  fetchMock.mockImplementation(async (_url, options) => ack(JSON.parse(options.body)));
  await vi.advanceTimersByTimeAsync(10_000);
  expect(bodyAt(1).overflow).toEqual({ ...report, evictedCount: 3 });
  expect(journal().overflow).toEqual([old]);
});

it("retains overflow and ordinary events when the response omits overflow acknowledgement", async () => {
  const report = { ...journal().context, id: id(700), evictedCount: 2 };
  journal().overflow = [{ report, updatedAt: Date.now() }];
  fetchMock.mockImplementation(async (_url, options) => {
    const body = JSON.parse(options.body);
    return Response.json({ connectionId: body.connectionId, acceptedIds: body.events.map((event: { id: string }) => event.id) });
  });
  await start();
  expect(bodyAt().overflow).toEqual(report);
  expect(journal().overflow[0].report).toEqual(report);
  expect(journal().observations).toHaveLength(1);
});

it("recovers only matching pre-end records using a separate bearer, with no heartbeat or active binding", async () => {
  const original = journal().observations[0];
  const later = { ...original, id: id(702), sequence: 2, observedAt: new Date(Date.now() + 1).toISOString() };
  journal().observations.push(later, { ...original, id: id(703), sequence: 3, attemptId: id(999) });
  delete session.binding;
  session.recovery = {
    ...journal().context, connectionId: id(708), credential: "ef".repeat(32),
    endedAt: original.observedAt, expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
  fetchMock.mockRejectedValueOnce(new Error("lost recovery acknowledgement"));
  await start();
  expect(bodyAt()).toEqual({ ...version, connectionId: id(708), recovery: true, events: [original] });
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe(`Bearer ${"ef".repeat(32)}`);
  expect(journal().observations).toHaveLength(3);
  fetchMock.mockImplementation(async (_url, options) => ack(JSON.parse(options.body)));
  await vi.advanceTimersByTimeAsync(1_500);
  expect(bodyAt(1)).toEqual(bodyAt());
  expect(journal().observations.map(event => event.id)).toEqual([later.id, id(703)]);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(session.binding).toBeUndefined();
  expect(session.recovery).toBeUndefined();
});
