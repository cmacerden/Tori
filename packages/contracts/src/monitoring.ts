import { z } from "zod";

export const monitoringVersion = { protocolVersion: 1, extensionVersion: "0.1.0" } as const;
const version = { protocolVersion: z.literal(1), extensionVersion: z.literal("0.1.0") };
export const extensionIdSchema = z.string().regex(/^[a-p]{32}$/);
export const monitoringSecretSchema = z.string().regex(/^[0-9a-f]{64}$/);
export const pairingRequestSchema = z.object({ classId: z.uuid(), activityId: z.uuid() }).strict();
export const pairingChallengeSchema = z.object({
  challenge: monitoringSecretSchema, studentId: z.uuid(), classId: z.uuid(), activityId: z.uuid(),
  expiresAt: z.iso.datetime({ offset: true }), ...version,
}).strict();
export const pairingRedemptionSchema = z.object({
  challenge: monitoringSecretSchema, studentId: z.uuid(), activityId: z.uuid(), ...version,
}).strict();
const binding = {
  connectionId: z.uuid(), readinessId: z.uuid(), studentId: z.uuid(), activityId: z.uuid(),
  expiresAt: z.iso.datetime({ offset: true }), ...version,
};
export const pairingCredentialSchema = z.object({ ...binding, credential: monitoringSecretSchema }).strict();
export const monitoringContactSchema = z.object({ connectionId: z.uuid(), ...version }).strict();
export const monitoringContactResultSchema = z.discriminatedUnion("state", [
  z.object({ ...binding, state: z.literal("ready"), attemptId: z.null(), monitoringSessionId: z.null() }).strict(),
  z.object({ ...binding, state: z.literal("active"), attemptId: z.uuid(), monitoringSessionId: z.uuid() }).strict(),
]);
