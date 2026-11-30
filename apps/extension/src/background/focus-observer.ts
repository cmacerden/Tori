import { z } from "zod";
import {
  monitoringObservationSchema, monitoringOverflowSchema, observationContextSchema, observationSignalSchema,
  type MonitoringObservation, type ObservationContext, type ObservationSignal,
} from "@tori/contracts";

export const escalateMs = 5_000;
export const settleMs = 250;
export const queueLimit = 5_000;
const overflowLimit = 512;
export const observationExpiryMs = 24 * 60 * 60 * 1_000;
const clockSchema = z.object({ wall: z.number().int().nonnegative(), mono: z.number().nonnegative() }).strict();
export type Clock = z.infer<typeof clockSchema>;
const departureSchema = z.object({
  id: z.uuid(), at: clockSchema, signals: z.array(observationSignalSchema).min(1).max(4), critical: z.boolean(),
}).strict();
export const observerStateSchema = z.object({
  context: observationContextSchema, tabId: z.number().int().nonnegative(), windowId: z.number().int().nonnegative(),
  departure: departureSchema.nullable(), blur: clockSchema.nullable(), last: clockSchema,
  observations: z.array(monitoringObservationSchema).max(queueLimit),
  overflow: z.array(z.object({
    report: monitoringOverflowSchema, updatedAt: clockSchema.shape.wall,
  }).strict()).max(overflowLimit).default([]),
  sequence: z.number().int().nonnegative(), droppedEvents: z.number().int().nonnegative(),
}).strict();
export type ObserverState = z.infer<typeof observerStateSchema>;

export function initialState(context: ObservationContext, tabId: number, windowId: number, now: Clock): ObserverState {
  return { context, tabId, windowId, departure: null, blur: null, last: now, observations: [], overflow: [], sequence: 0, droppedEvents: 0 };
}

function record(
  state: ObserverState, kind: MonitoringObservation["kind"], now: Clock,
  options: Partial<Pick<MonitoringObservation, "recovered" | "clockAnomaly" | "warning" | "durationMs">> = {},
): ObserverState {
  const departure = state.departure;
  const observation = monitoringObservationSchema.parse({
    ...state.context, id: crypto.randomUUID(), sequence: state.sequence + 1, kind,
    departureId: departure?.id ?? null, departureAt: departure ? new Date(departure.at.wall).toISOString() : null,
    observedAt: new Date(now.wall).toISOString(), durationMs: null, signals: departure?.signals ?? [],
    recovered: false, clockAnomaly: false, warning: null, ...options,
  });
  const overflow = [...state.overflow];
  if (state.observations.length === queueLimit) {
    // Scope the notice to the evicted record, not to the currently active attempt.
    const { studentId, activityId, attemptId, monitoringSessionId, connectionId } = state.observations[0];
    const index = overflow.findIndex(({ report }) => report.connectionId === connectionId &&
      report.monitoringSessionId === monitoringSessionId && report.attemptId === attemptId &&
      report.studentId === studentId && report.activityId === activityId);
    const prior = overflow[index]?.report;
    // shortcut: fail the sampling cycle rather than silently evict a pending loss notice; revisit before supporting more than 512 pending scopes.
    if (index < 0 && overflow.length === overflowLimit) throw new Error("Overflow report storage reached its limit.");
    overflow[index < 0 ? overflow.length : index] = { updatedAt: now.wall, report: monitoringOverflowSchema.parse({
      studentId, activityId, attemptId, monitoringSessionId, connectionId,
      id: prior?.id ?? crypto.randomUUID(), evictedCount: (prior?.evictedCount ?? 0) + 1,
    }) };
  }
  return {
    ...state, sequence: observation.sequence,
    droppedEvents: state.droppedEvents + Number(state.observations.length === queueLimit),
    observations: [...state.observations, observation].slice(-queueLimit), overflow,
  };
}

export function warningResult(state: ObserverState, now: Clock, warning: MonitoringObservation["warning"]): ObserverState {
  return record(state, "warning", now, { warning });
}

// A stopped worker, late observation poll or inconsistent clock cannot prove continuous absence.
export function interrupt(state: ObserverState, now: Clock, recovered: boolean, clockAnomaly = false): ObserverState {
  return { ...record(state, "coverage-interrupted", now, { recovered, clockAnomaly }), departure: null, blur: null, last: now };
}

export function observe(
  state: ObserverState, signals: ObservationSignal[], now: Clock, ambiguous = false,
): ObserverState {
  const wallDelta = now.wall - state.last.wall;
  const monoDelta = now.mono - state.last.mono;
  const clockAnomaly = wallDelta < 0 || monoDelta < 0 || Math.abs(wallDelta - monoDelta) > 1_000;
  if (clockAnomaly || ((state.departure || state.blur) && monoDelta > 2_000)) {
    state = interrupt(state, now, false, clockAnomaly);
  }
  state = { ...state, last: now };
  if (ambiguous && !state.departure && signals.length === 1 && signals[0] === "window-blurred") {
    const at = state.blur ?? now;
    if (now.mono - at.mono < settleMs) return { ...state, blur: at };
  }
  if (signals.length) {
    if (!state.departure) {
      const at = state.blur ?? now;
      state = { ...state, blur: null, departure: { id: crypto.randomUUID(), at, signals, critical: false } };
      state = record(state, "departure", now, { durationMs: Math.max(0, Math.floor(now.mono - at.mono)) });
    } else {
      state = { ...state, departure: { ...state.departure, signals: [...new Set([...state.departure.signals, ...signals])] } };
    }
  }
  if (state.departure) {
    const durationMs = Math.max(0, Math.floor(now.mono - state.departure.at.mono));
    if (!state.departure.critical && durationMs >= escalateMs) {
      state = record(state, "critical", now, { durationMs });
      state = { ...state, departure: { ...state.departure!, critical: true } };
    }
    if (!signals.length) {
      state = record(state, "return", now, { durationMs });
      state = { ...state, departure: null };
    }
  }
  return { ...state, blur: null };
}
