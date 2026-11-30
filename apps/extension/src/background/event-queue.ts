import { z } from "zod";
import {
  monitoringBatchBytes, monitoringBatchLimit, monitoringEventAckSchema, monitoringEventBatchSchema, monitoringVersion,
  type ObservationContext,
} from "@tori/contracts";
import { toriOrigin } from "../config";
import { observationExpiryMs, observerStateSchema, type ObserverState } from "./focus-observer";
import { serializeExtensionWork, storedBinding, validateContact } from "./pairing";
import { finishRecovery, storedRecovery } from "./recovery";

const heartbeatMs = 10_000;
const renewalWindowMs = 60_000;
export const deliverySchema = z.object({
  connectionId: z.uuid(), nextAt: z.number().int().nonnegative(), failures: z.number().int().min(0).max(30), blocked: z.boolean(),
}).strict();
type Schedule = z.infer<typeof deliverySchema>;

async function storedTarget() {
  const active = await storedBinding();
  if (active?.active && Date.parse(active.credential.expiresAt) > Date.now()) {
    return { ...active.credential, ...active.active, active, endedAt: undefined };
  }
  const recovery = await storedRecovery();
  return recovery ? { ...recovery, active: null } : null;
}
type Target = NonNullable<Awaited<ReturnType<typeof storedTarget>>>;

function eventBatch(target: Target, state: ObserverState | null) {
  const matches = (item: ObservationContext) => item.studentId === target.studentId &&
    item.activityId === target.activityId && item.attemptId === target.attemptId &&
    item.monitoringSessionId === target.monitoringSessionId;
  const cutoff = Date.now() - observationExpiryMs;
  const endedAt = target.endedAt ? Date.parse(target.endedAt) : Infinity;
  const overflow = state?.overflow.find(item => item.updatedAt >= cutoff && matches(item.report))?.report;
  const envelope = { connectionId: target.connectionId, ...monitoringVersion,
    ...(overflow && { overflow }), ...(target.endedAt && { recovery: true as const }) };
  const events = [];
  for (const event of state?.observations ?? []) {
    const observedAt = Date.parse(event.observedAt);
    if (!matches(event) || observedAt < cutoff || observedAt > endedAt) continue;
    const candidate = { ...envelope, events: [...events, event] };
    if (new TextEncoder().encode(JSON.stringify(candidate)).byteLength > monitoringBatchBytes) break;
    events.push(event);
    if (events.length === monitoringBatchLimit) break;
  }
  return events.length || overflow ? monitoringEventBatchSchema.parse({ ...envelope, events }) : null;
}

// Fetch never holds the observation/logout lock; only snapshot and guarded ack writes do.
export function startEventDelivery(trusted: Promise<void>, onDenied: () => Promise<void> = async () => undefined) {
  let pending: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function sameBinding(expected: Target) {
    const current = await storedTarget();
    return current?.connectionId === expected.connectionId && current.credential === expected.credential ? current : null;
  }

  async function scheduleNext() {
    await serializeExtensionWork(async () => {
      const target = await storedTarget();
      if (!target) return;
      const parsed = deliverySchema.safeParse((await chrome.storage.session.get("delivery")).delivery);
      const nextAt = parsed.success && parsed.data.connectionId === target.connectionId ? parsed.data.nextAt : Date.now();
      const delay = Math.max(1, Math.min(nextAt, Date.parse(target.expiresAt)) - Date.now());
      timer = setTimeout(() => { void refresh(); }, Math.min(2_147_483_647, delay));
    });
  }

  async function run() {
    await trusted;
    const prepared = await serializeExtensionWork(async () => {
      const target = await storedTarget();
      if (!target) return null;
      const remaining = Date.parse(target.expiresAt) - Date.now();
      const parsed = deliverySchema.safeParse((await chrome.storage.session.get("delivery")).delivery);
      const schedule: Schedule = parsed.success && parsed.data.connectionId === target.connectionId
        ? parsed.data : { connectionId: target.connectionId, nextAt: 0, failures: 0, blocked: false };
      if (schedule.nextAt > Date.now() + 5 * 60_000) {
        schedule.nextAt = Date.now() + heartbeatMs;
        await chrome.storage.session.set({ delivery: schedule });
      }
      if (schedule.nextAt > Date.now()) return null;
      let batch = null;
      // Contact returns the server expiry; an event acknowledgement does not.
      if (!schedule.blocked && (!target.active || remaining > renewalWindowMs)) {
        const stored = (await chrome.storage.local.get("observer")).observer;
        const journal = observerStateSchema.safeParse(stored);
        try {
          if (stored !== undefined && !journal.success) schedule.blocked = true;
          else batch = eventBatch(target, journal.success ? journal.data : null);
        } catch { schedule.blocked = true; }
      }
      if (!target.active && !batch) {
        if (schedule.blocked) await chrome.storage.session.remove("recovery");
        else await finishRecovery(target.attemptId, target.endedAt);
        return null;
      }
      // Reserve before network so a worker restart cannot immediately resend in a loop.
      await chrome.storage.session.set({ delivery: { ...schedule, nextAt: Date.now() + heartbeatMs } });
      return { target, schedule, batch };
    });
    if (!prepared) return;
    const { target, schedule, batch } = prepared;
    let response: Response | undefined;
    let denied = false;
    try {
      response = await fetch(`${toriOrigin}/api/monitoring/${batch ? "events" : "contact"}`, {
        method: "POST", credentials: "omit", redirect: "error", cache: "no-store",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${target.credential}` },
        body: JSON.stringify(batch ?? { connectionId: target.connectionId, ...monitoringVersion }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error("Contact not confirmed.");
      const raw: unknown = await response.json();
      await serializeExtensionWork(async () => {
        const current = await sameBinding(target);
        if (!current) return;
        if (batch) {
          const ack = monitoringEventAckSchema.parse(raw);
          const ids = new Set(ack.acceptedIds);
          if (ack.connectionId !== batch.connectionId || ids.size !== batch.events.length ||
              ack.acceptedIds.length !== batch.events.length || !batch.events.every(event => ids.has(event.id)) ||
              ack.acceptedOverflow?.id !== batch.overflow?.id ||
              ack.acceptedOverflow?.evictedCount !== batch.overflow?.evictedCount) {
            throw new Error("Acknowledgement not confirmed.");
          }
          const journal = observerStateSchema.parse((await chrome.storage.local.get("observer")).observer);
          const sent = new Map(batch.events.map(event => [event.id, event]));
          await chrome.storage.local.set({ observer: {
            ...journal, observations: journal.observations.filter(event => {
              const acknowledged = sent.get(event.id);
              return !acknowledged || acknowledged.connectionId !== event.connectionId ||
                acknowledged.sequence !== event.sequence || acknowledged.attemptId !== event.attemptId ||
                acknowledged.monitoringSessionId !== event.monitoringSessionId;
            }),
            overflow: journal.overflow.filter(({ report }) => report.id !== ack.acceptedOverflow?.id ||
              report.evictedCount !== ack.acceptedOverflow?.evictedCount),
          } });
        } else if (current.active) {
          let contact;
          try { contact = validateContact(current.active, raw); } catch { denied = true; throw new Error("Binding changed."); }
          // A delayed heartbeat cannot overwrite a newer expiry received by manual contact.
          if (Date.parse(contact.expiresAt) > Date.parse(current.expiresAt)) {
            await chrome.storage.session.set({ binding: {
              ...current.active, credential: { ...current.active.credential, expiresAt: contact.expiresAt },
            } });
          }
        }
        await chrome.storage.session.set({ delivery: { ...schedule, failures: 0, nextAt: Date.now() + heartbeatMs } });
        await chrome.action.setBadgeText({ text: schedule.blocked ? "!" : "" });
      });
    } catch {
      let removed = false;
      await serializeExtensionWork(async () => {
        if (!await sameBinding(target)) return;
        if (denied || response?.status === 401 || response?.status === 403 ||
            (!target.active && (response?.status === 400 || response?.status === 409))) {
          await chrome.storage.session.remove(target.active ? "binding" : "recovery");
          await chrome.storage.session.remove("delivery");
          removed = target.active !== null;
        } else {
          const failures = Math.min(30, schedule.failures + 1);
          const blocked = schedule.blocked || response?.status === 400 || response?.status === 409;
          const delay = response?.status === 429 ? Math.max(60_000, Math.min(300_000, Number(response.headers.get("Retry-After")) * 1_000 || 60_000)) :
            blocked ? heartbeatMs : Math.min(30_000, 1_000 * 2 ** (failures - 1)) * (1 + Math.random() * 0.25);
          await chrome.storage.session.set({ delivery: {
            ...schedule, failures, blocked, nextAt: Date.now() + Math.ceil(delay),
          } });
        }
        await chrome.action.setBadgeText({ text: "!" });
      });
      if (removed) await onDenied();
    }
  }

  function refresh(): Promise<void> {
    if (pending) return pending;
    clearTimeout(timer);
    let failed = false;
    pending = run().catch(async () => {
      failed = true;
      await chrome.action.setBadgeText({ text: "!" }).catch(() => undefined);
    }).finally(async () => {
      try {
        if (failed) timer = setTimeout(() => { void refresh(); }, heartbeatMs);
        else await scheduleNext();
      } catch {
        timer = setTimeout(() => { void refresh(); }, heartbeatMs);
      }
      pending = undefined;
    });
    return pending;
  }
  void trusted.then(refresh).catch(() => undefined);
  return { refresh };
}
