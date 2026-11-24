import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(), getUser: vi.fn(), authClient: vi.fn(), monitoringDatabase: vi.fn(),
}));
vi.mock("../../apps/web/src/server/supabase", () => ({
  appOrigin: () => "https://tori.example", authClient: mocks.authClient,
}));
vi.mock("../../apps/web/src/server/monitoring/database", () => ({ monitoringDatabase: mocks.monitoringDatabase }));

import { POST as issue } from "../../apps/web/src/app/api/monitoring/pairing/route";
import { POST as redeem } from "../../apps/web/src/app/api/monitoring/connection/route";
import { POST as contact } from "../../apps/web/src/app/api/monitoring/contact/route";

const extensionId = "abcdefghijklmnopabcdefghijklmnop";
const studentId = "a0310000-0000-4000-8000-000000000002";
const classId = "a0310000-0000-4000-8000-000000000011";
const activityId = "a0310000-0000-4000-8000-000000000021";
const connectionId = "a0310000-0000-4000-8000-000000000041";
const readinessId = "a0310000-0000-4000-8000-000000000042";
const expiresAt = "2026-11-25T01:01:00Z";
const version = { protocolVersion: 1, extensionVersion: "0.1.0" };
const challenge = "ab".repeat(32);
const credential = "cd".repeat(32);
const request = (origin: string, body: unknown, authorization?: string) => new Request("https://tori.example/api/monitoring", {
  method: "POST", headers: {
    Origin: origin, "Content-Type": "application/json",
    ...(authorization ? { Authorization: authorization } : {}),
  }, body: JSON.stringify(body),
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("TORI_EXTENSION_ID", extensionId);
  mocks.getUser.mockResolvedValue({ data: { user: { id: studentId, email_confirmed_at: expiresAt } }, error: null });
  mocks.authClient.mockResolvedValue({ rpc: mocks.rpc, auth: { getUser: mocks.getUser } });
  mocks.monitoringDatabase.mockReturnValue({ rpc: mocks.rpc });
});

it("blocks foreign-page requests before authentication or privileged database access", async () => {
  for (const handler of [issue, redeem, contact]) {
    const result = await handler(request("https://foreign.example", {}));
    expect(result.status).toBe(403);
    expect(result.headers.get("Cache-Control")).toBe("no-store");
    expect(result.headers.get("Access-Control-Allow-Origin")).toBeNull();
  }
  expect(mocks.authClient).not.toHaveBeenCalled();
  expect(mocks.monitoringDatabase).not.toHaveBeenCalled();
});

it("refuses missing configuration and anonymous or unverified website identities", async () => {
  vi.stubEnv("TORI_EXTENSION_ID", "");
  expect((await issue(request("https://tori.example", { classId, activityId }))).status).toBe(403);
  expect(mocks.authClient).not.toHaveBeenCalled();
  vi.stubEnv("TORI_EXTENSION_ID", extensionId);
  for (const user of [null, { id: studentId, email_confirmed_at: null }]) {
    mocks.getUser.mockResolvedValueOnce({ data: { user }, error: null });
    expect((await issue(request("https://tori.example", { classId, activityId }))).status).toBe(403);
  }
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("uses only the authenticated student's client to issue a non-cacheable challenge", async () => {
  const response = { challenge, studentId, classId, activityId, expiresAt, ...version };
  mocks.rpc.mockResolvedValue({ data: response, error: null });
  const result = await issue(request("https://tori.example", { classId, activityId }));
  expect(result.status).toBe(200);
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(await result.json()).toEqual(response);
  expect(mocks.monitoringDatabase).not.toHaveBeenCalled();
});

it("returns scoped credentials only to a challenge-bearing supported extension", async () => {
  const response = { connectionId, readinessId, credential, studentId, activityId, expiresAt, ...version };
  mocks.rpc.mockResolvedValue({ data: response, error: null });
  const result = await redeem(request(`chrome-extension://${extensionId}`, { challenge, studentId, activityId, ...version }));
  expect(result.status).toBe(200);
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(await result.json()).toEqual(response);
  expect(mocks.authClient).not.toHaveBeenCalled();
  mocks.rpc.mockClear();
  expect((await redeem(request(`chrome-extension://${extensionId}`, { studentId, activityId, ...version }))).status).toBe(403);
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("never substitutes cookies or a connection ID for a monitoring credential", async () => {
  const input = { connectionId, ...version };
  const result = await contact(request(`chrome-extension://${extensionId}`, input));
  expect(result.status).toBe(403);
  expect(mocks.rpc).not.toHaveBeenCalled();
  mocks.rpc.mockResolvedValue({ data: {
    connectionId, readinessId, studentId, activityId, expiresAt, ...version,
    state: "active", attemptId: "a0310000-0000-4000-8000-000000000051",
    monitoringSessionId: "a0310000-0000-4000-8000-000000000052",
  }, error: null });
  const active = await contact(request(`chrome-extension://${extensionId}`, input, `Bearer ${credential}`));
  expect(active.status).toBe(200);
  expect(await active.json()).toMatchObject({ state: "active" });
});

it("does not return SQL errors or credential details on failure", async () => {
  mocks.rpc.mockResolvedValue({ data: null, error: { message: `secret ${credential}` } });
  const result = await redeem(request(`chrome-extension://${extensionId}`, { challenge, studentId, activityId, ...version }));
  expect(result.status).toBe(403);
  expect(await result.text()).not.toContain(credential);
});
