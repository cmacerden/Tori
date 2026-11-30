import { beforeEach, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../../apps/web/src/server/supabase", () => ({ appOrigin: () => "https://tori.example" }));
vi.mock("../../apps/web/src/server/monitoring/database", () => ({ monitoringDatabase: () => ({ rpc }) }));

import { POST } from "../../apps/web/src/app/api/monitoring/events/route";

const id = (n: number) => `a0330000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const extensionId = "abcdefghijklmnopabcdefghijklmnop";
const credential = "ab".repeat(32);
const version = { protocolVersion: 1, extensionVersion: "0.1.0" };
const connectionId = id(1);
const time = "2026-11-27T01:00:00Z";
const departure = {
  connectionId, id: id(2), studentId: id(3), activityId: id(4), attemptId: id(5), monitoringSessionId: id(6),
  sequence: 1, kind: "departure", departureId: id(7), departureAt: time, observedAt: time,
  durationMs: 0, signals: ["window-blurred"], recovered: false, clockAnomaly: false, warning: null,
};
const critical = { ...departure, id: id(8), sequence: 2, kind: "critical", durationMs: 5_000 };
const batch = { ...version, connectionId, events: [critical, departure] };
const acknowledgement = { connectionId, acceptedIds: [critical.id, departure.id] };
const overflow = {
  id: id(11), connectionId, studentId: departure.studentId, activityId: departure.activityId,
  attemptId: departure.attemptId, monitoringSessionId: departure.monitoringSessionId, evictedCount: 3,
};

function send(body: unknown, {
  origin = `chrome-extension://${extensionId}`, authorization = `Bearer ${credential}`,
} = {}) {
  return POST(new Request("https://tori.example/api/monitoring/events", {
    method: "POST", headers: { Origin: origin, Authorization: authorization, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
}

beforeEach(() => {
  vi.stubEnv("TORI_EXTENSION_ID", extensionId);
  rpc.mockReset().mockResolvedValue({ data: acknowledgement, error: null });
});

it("requires the expected extension origin and a bearer capability", async () => {
  expect((await send(batch, { origin: "https://tori.example" })).status).toBe(403);
  expect((await send(batch, { authorization: "" })).status).toBe(403);
  expect(rpc).not.toHaveBeenCalled();
});

it("rejects oversized, untyped, duplicate, and malformed records before calling the database", async () => {
  for (const body of [
    { ...batch, protocolVersion: 2 },
    { ...batch, padding: "x".repeat(65_536) },
    { ...batch, events: [] },
    { ...batch, events: Array.from({ length: 101 }, (_, i) => ({ ...departure, id: id(100 + i), sequence: i + 1 })) },
    { ...batch, events: [departure, departure] },
    { ...batch, events: [departure, { ...critical, sequence: 1 }] },
    { ...batch, events: [{ ...departure, sequence: 0 }] },
    { ...batch, events: [{ ...critical, durationMs: 4_999 }] },
    { ...batch, events: [{ ...departure, url: "https://unrelated.example" }] },
    { ...batch, events: [{ ...departure, kind: "coverage-interrupted", durationMs: 1 }] },
    { ...batch, overflow: { ...overflow, evictedCount: 0 } },
    { ...batch, overflow: { ...overflow, evictedCount: 1.5 } },
    { ...batch, overflow: { ...overflow, url: "https://unrelated.example" } },
  ]) expect((await send(body)).status).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
});

it("accepts a standalone overflow report only with an exact database acknowledgement", async () => {
  const input = { ...batch, events: [], overflow };
  const ack = { connectionId, acceptedIds: [], acceptedOverflow: { id: overflow.id, evictedCount: 3 } };
  for (const data of [
    { connectionId, acceptedIds: [] },
    { ...ack, acceptedOverflow: { ...ack.acceptedOverflow, evictedCount: 2 } },
    { ...ack, acceptedOverflow: { ...ack.acceptedOverflow, id: departure.id } },
  ]) {
    rpc.mockResolvedValueOnce({ data, error: null });
    expect((await send(input)).status).toBe(503);
  }
  rpc.mockResolvedValueOnce({ data: ack, error: null });
  const response = await send(input);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(ack);
  expect(rpc).toHaveBeenLastCalledWith("ingest_monitoring_observations", expect.objectContaining({ events: [], overflow }));
});

it("passes out-of-order events to the scoped transaction and returns a non-cacheable, exact ack", async () => {
  const response = await send(batch);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual(acknowledgement);
  expect(rpc).toHaveBeenCalledWith("ingest_monitoring_observations", {
    connection: connectionId, credential, target_extension: extensionId,
    protocol_version: 1, extension_version: "0.1.0", events: batch.events,
  });
});

it("routes after-end batches through a distinct recovery credential check", async () => {
  const response = await send({ ...batch, recovery: true });
  expect(response.status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("recover_monitoring_observations", expect.objectContaining({
    connection: connectionId, credential, events: batch.events,
  }));
});

it("does not acknowledge a partial or misbound database response", async () => {
  for (const data of [
    { ...acknowledgement, connectionId: id(9) },
    { ...acknowledgement, acceptedIds: [departure.id] },
    { ...acknowledgement, acceptedIds: [departure.id, departure.id] },
  ]) {
    rpc.mockResolvedValueOnce({ data, error: null });
    expect((await send(batch)).status).toBe(503);
  }
});

it.each([["42501", 403], ["PT409", 409], ["PT429", 429], ["unavailable", 503]])(
  "reports %s without leaking database errors",
  async (code, status) => {
    rpc.mockResolvedValueOnce({ data: null, error: { code, message: "private detail" } });
    const response = await send(batch);
    expect(response.status).toBe(status);
    expect(await response.text()).not.toContain("private detail");
    if (status === 429) expect(response.headers.get("Retry-After")).toBe("60");
  },
);
