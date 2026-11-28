import "server-only";
import {
  extensionIdSchema, monitoringSecretSchema, pairingRequestSchema, pairingChallengeSchema,
  pairingRedemptionSchema, pairingCredentialSchema, monitoringContactSchema, monitoringContactResultSchema,
} from "@tori/contracts";

type RpcClient = { rpc: (name: string, args: Record<string, string | number>) => PromiseLike<{ data: unknown; error: unknown }> };

export function checkPairingOrigin(request: Request, websiteOrigin: string, extensionId: string, source: "website" | "extension") {
  extensionIdSchema.parse(extensionId);
  const expected = source === "website" ? websiteOrigin : `chrome-extension://${extensionId}`;
  if (request.headers.get("origin") !== expected) throw new Error("Pairing unavailable.");
}

export async function readPairingBody(request: Request, maxBytes = 2048): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json" || !request.body) {
    throw new Error("JSON required.");
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error("Pairing request too large.");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

export async function issueChallenge(db: RpcClient, input: unknown, extensionId: string) {
  const { classId, activityId } = pairingRequestSchema.parse(input);
  const { data, error } = await db.rpc("issue_pairing_challenge", {
    target_class: classId, target_activity: activityId, target_extension: extensionIdSchema.parse(extensionId),
  });
  if (error) throw new Error("Pairing unavailable.");
  return pairingChallengeSchema.parse(data);
}

export async function redeemChallenge(db: RpcClient, input: unknown, extensionId: string) {
  const parsed = pairingRedemptionSchema.parse(input);
  const { data, error } = await db.rpc("redeem_pairing_challenge", {
    challenge: parsed.challenge, target_student: parsed.studentId, target_activity: parsed.activityId,
    target_extension: extensionIdSchema.parse(extensionId), protocol_version: parsed.protocolVersion, extension_version: parsed.extensionVersion,
  });
  if (error) throw new Error("Pairing unavailable.");
  return pairingCredentialSchema.parse(data);
}

export function monitoringBearer(authorization: string | null) {
  if (!authorization?.startsWith("Bearer ")) throw new Error("Pairing unavailable.");
  return monitoringSecretSchema.parse(authorization.slice(7));
}

export class MonitoringContactDenied extends Error {}

export async function contactConnection(db: RpcClient, input: unknown, authorization: string | null, extensionId: string) {
  const parsed = monitoringContactSchema.parse(input);
  let credential;
  try { credential = monitoringBearer(authorization); }
  catch { throw new MonitoringContactDenied("Pairing unavailable."); }
  const { data, error } = await db.rpc("contact_monitoring_connection", {
    connection: parsed.connectionId, credential, target_extension: extensionIdSchema.parse(extensionId),
    protocol_version: parsed.protocolVersion, extension_version: parsed.extensionVersion,
  });
  if (error) {
    if (typeof error === "object" && "code" in error && error.code === "42501") {
      throw new MonitoringContactDenied("Pairing unavailable.");
    }
    throw new Error("Monitoring contact unavailable.");
  }
  return monitoringContactResultSchema.parse(data);
}
