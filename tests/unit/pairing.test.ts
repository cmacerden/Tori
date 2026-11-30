import { describe, expect, it, vi } from "vitest";
import {
  checkPairingOrigin, readPairingBody, issueChallenge, redeemChallenge, contactConnection,
} from "../../apps/web/src/server/monitoring/pairing";

const extensionId = "abcdefghijklmnopabcdefghijklmnop";
const classId = "a0310000-0000-4000-8000-000000000011";
const activityId = "a0310000-0000-4000-8000-000000000021";
const studentId = "a0310000-0000-4000-8000-000000000002";
const connectionId = "a0310000-0000-4000-8000-000000000041";
const readinessId = "a0310000-0000-4000-8000-000000000042";
const expiresAt = "2026-11-25T01:01:00Z";
const challenge = "ab".repeat(32);
const credential = "cd".repeat(32);
const version = { protocolVersion: 1, extensionVersion: "0.1.0" };
const redemption = { challenge, studentId, activityId, ...version };
const ready = { connectionId, readinessId, credential, studentId, activityId, expiresAt, ...version };
const db = (data: unknown, error: unknown = null) => ({ rpc: vi.fn().mockResolvedValue({ data, error }) });

describe("pairing origin boundary", () => {
  const request = (origin?: string) => new Request("https://tori.example/api/monitoring/pairing", {
    method: "POST", headers: origin ? { Origin: origin } : {},
  });
  it("accepts only the exact configured website origin", () => {
    expect(() => checkPairingOrigin(request("https://tori.example"), "https://tori.example", extensionId, "website")).not.toThrow();
    for (const origin of [undefined, "null", "https://foreign.example", "https://tori.example.evil", `chrome-extension://${extensionId}`]) {
      expect(() => checkPairingOrigin(request(origin), "https://tori.example", extensionId, "website")).toThrow();
    }
  });
  it("separately checks the exact supported extension ID/origin and fails closed without configuration", () => {
    expect(() => checkPairingOrigin(request(`chrome-extension://${extensionId}`), "https://tori.example", extensionId, "extension")).not.toThrow();
    for (const origin of [undefined, "null", "https://tori.example", `chrome-extension://${"a".repeat(32)}`]) {
      expect(() => checkPairingOrigin(request(origin), "https://tori.example", extensionId, "extension")).toThrow();
    }
    expect(() => checkPairingOrigin(request("https://tori.example"), "https://tori.example", "", "website")).toThrow();
  });
});

it("bounds streamed JSON, even with a missing or false Content-Length", async () => {
  const request = (body: string) => new Request("https://tori.example", {
    method: "POST", headers: { "Content-Type": "application/json", "Content-Length": "1" }, body,
  });
  await expect(readPairingBody(request('{"activityId":"ok"}'))).resolves.toEqual({ activityId: "ok" });
  await expect(readPairingBody(request(JSON.stringify({ value: "x".repeat(2048) })))).rejects.toThrow();
  await expect(readPairingBody(request("{"))).rejects.toThrow();
  await expect(readPairingBody(new Request("https://tori.example", { method: "POST", body: "{}" }))).rejects.toThrow();
});

it("issues a challenge only through the student-scoped authorized RPC", async () => {
  const result = { challenge, studentId, classId, activityId, expiresAt, ...version };
  const client = db(result);
  await expect(issueChallenge(client, { classId, activityId }, extensionId)).resolves.toEqual(result);
  expect(client.rpc).toHaveBeenCalledWith("issue_pairing_challenge", {
    target_class: classId, target_activity: activityId, target_extension: extensionId,
  });
  await expect(issueChallenge(client, { classId, activityId, role: "student" }, extensionId)).rejects.toThrow();
  expect(client.rpc).toHaveBeenCalledTimes(1);
});

it("redeems a one-use challenge without trusting a role, score, deadline or extension ID from the payload", async () => {
  const client = db(ready);
  await expect(redeemChallenge(client, redemption, extensionId)).resolves.toEqual(ready);
  expect(client.rpc).toHaveBeenCalledWith("redeem_pairing_challenge", {
    challenge, target_student: studentId, target_activity: activityId,
    target_extension: extensionId, protocol_version: 1, extension_version: "0.1.0",
  });
  for (const input of [
    { ...redemption, protocolVersion: 2 }, { ...redemption, extensionVersion: "0.0.1" },
    { ...redemption, challenge: "guess" }, { ...redemption, studentId: "bad" },
    { ...redemption, extensionId }, { ...redemption, deadlineAt: expiresAt },
  ]) await expect(redeemChallenge(client, input, extensionId)).rejects.toThrow();
  expect(client.rpc).toHaveBeenCalledTimes(1);
});

it("requires a scoped credential as well as extension origin for contact", async () => {
  const status = { connectionId, readinessId, studentId, activityId, expiresAt, state: "ready", attemptId: null, monitoringSessionId: null, ...version };
  const client = db(status);
  const input = { connectionId, ...version };
  await expect(contactConnection(client, input, `Bearer ${credential}`, extensionId)).resolves.toEqual(status);
  expect(client.rpc).toHaveBeenCalledWith("contact_monitoring_connection", {
    connection: connectionId, credential, target_extension: extensionId, protocol_version: 1, extension_version: "0.1.0",
  });
  for (const auth of [null, "", "Bearer guess", `Basic ${credential}`]) {
    await expect(contactConnection(client, input, auth, extensionId)).rejects.toThrow();
  }
  expect(client.rpc).toHaveBeenCalledTimes(1);
});

it("does not leak database errors, token hashes, keys or unexpected response fields", async () => {
  await expect(redeemChallenge(db(null, { message: "secret detail" }), redemption, extensionId)).rejects.toThrow("Pairing unavailable.");
  await expect(redeemChallenge(db({ ...ready, tokenHash: "private" }), redemption, extensionId)).rejects.toThrow();
  await expect(redeemChallenge(db({ ...ready, credential: "weak" }), redemption, extensionId)).rejects.toThrow();
});
