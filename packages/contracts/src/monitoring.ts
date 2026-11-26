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

export const extensionStatusSchema = z.object({
  extensionId: extensionIdSchema, protocolVersion: z.literal(1), extensionVersion: z.literal("0.1.0"),
  state: z.enum(["unpaired", "ready", "active"]), expiresAt: z.iso.datetime({ offset: true }).nullable(),
  readinessId: z.uuid().nullable(), activityId: z.uuid().nullable(), attemptId: z.uuid().nullable(),
}).strict();
export const extensionCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("identify"), studentId: z.uuid() }).strict(),
  z.object({ type: z.literal("status"), studentId: z.uuid() }).strict(),
  z.object({ type: z.literal("pair"), challenge: pairingChallengeSchema }).strict(),
  z.object({ type: z.literal("clear") }).strict(),
]);
export const observationSignalSchema = z.enum(["tab-switched", "tab-closed", "window-blurred", "window-closed"]);
export const observationContextSchema = z.object({
  studentId: z.uuid(), activityId: z.uuid(), attemptId: z.uuid(), monitoringSessionId: z.uuid(), connectionId: z.uuid(),
}).strict();
export const monitoringObservationSchema = z.object({
  ...observationContextSchema.shape,
  id: z.uuid(), sequence: z.number().int().positive(),
  kind: z.enum(["departure", "return", "critical", "coverage-interrupted", "warning"]),
  departureId: z.uuid().nullable(), departureAt: z.iso.datetime({ offset: true }).nullable(),
  observedAt: z.iso.datetime({ offset: true }), durationMs: z.number().int().nonnegative().nullable(),
  signals: z.array(observationSignalSchema).max(4),
  recovered: z.boolean(), clockAnomaly: z.boolean(),
  warning: z.enum(["attempted", "accepted", "denied", "failed"]).nullable(),
}).strict();
export const extensionPageRequestSchema = z.object({
  channel: z.literal("tori:request"), requestId: z.uuid(), protocolVersion: z.literal(1), command: extensionCommandSchema,
}).strict();
export type MonitoringObservation = z.infer<typeof monitoringObservationSchema>;
export type ObservationSignal = z.infer<typeof observationSignalSchema>;
export type ObservationContext = z.infer<typeof observationContextSchema>;
const reply = { channel: z.literal("tori:response"), requestId: z.uuid(), protocolVersion: z.literal(1) };
export const extensionPageReplySchema = z.discriminatedUnion("ok", [
  z.object({ ...reply, ok: z.literal(true), status: extensionStatusSchema }).strict(),
  z.object({ ...reply, ok: z.literal(false), message: z.string().min(1).max(160) }).strict(),
]);
export type ExtensionCommand = z.infer<typeof extensionCommandSchema>;
export type ExtensionStatus = z.infer<typeof extensionStatusSchema>;
