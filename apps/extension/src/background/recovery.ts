import { z } from "zod";
import {
  monitoringRecoveryGrantSchema, monitoringRecoveryProposalSchema, monitoringSecretSchema, recoveryCandidateLimit,
} from "@tori/contracts";
import { observationExpiryMs, observerStateSchema } from "./focus-observer";

const offerSchema = monitoringRecoveryProposalSchema.extend({
  studentId: z.uuid(), tabId: z.number().int(), windowId: z.number().int(),
  credential: monitoringSecretSchema, validUntil: z.number().int(),
});
const recoverySchema = monitoringRecoveryGrantSchema.extend({ credential: monitoringSecretSchema });
const cutoffsSchema = z.record(z.uuid(), z.iso.datetime({ offset: true }));
const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");

export async function storedRecovery() {
  const parsed = recoverySchema.safeParse((await chrome.storage.session.get("recovery")).recovery);
  return parsed.success && Date.parse(parsed.data.expiresAt) > Date.now() ? parsed.data : null;
}

export async function clearRecovery() {
  await chrome.storage.session.remove("recoveryOffer");
  await chrome.storage.session.remove("recovery");
  await chrome.storage.session.remove("recoveryCutoffs");
}

async function knownCutoffs() {
  const parsed = cutoffsSchema.safeParse((await chrome.storage.session.get("recoveryCutoffs")).recoveryCutoffs);
  return parsed.success ? parsed.data : {};
}

export async function finishRecovery(attemptId: string, endedAt: string) {
  const cutoffs = await knownCutoffs();
  delete cutoffs[attemptId];
  await chrome.storage.session.set({ recoveryCutoffs: { ...Object.fromEntries(Object.entries(cutoffs).slice(-(recoveryCandidateLimit - 1))), [attemptId]: endedAt } });
  await chrome.storage.session.remove("recovery");
}

export async function prepareRecovery(studentId: string, tabId: number, windowId: number) {
  const journal = observerStateSchema.safeParse((await chrome.storage.local.get("observer")).observer);
  if (!journal.success || journal.data.context.studentId !== studentId) return undefined;
  const cutoff = Date.now() - observationExpiryMs;
  const ended = await knownCutoffs();
  const candidates = new Set<string>();
  for (const item of journal.data.overflow) {
    if (item.report.studentId === studentId && item.updatedAt >= cutoff) candidates.add(item.report.attemptId);
  }
  for (const event of journal.data.observations) {
    const observedAt = Date.parse(event.observedAt);
    if (event.studentId === studentId && observedAt >= cutoff &&
        (!ended[event.attemptId] || observedAt <= Date.parse(ended[event.attemptId]))) candidates.add(event.attemptId);
  }
  if (!candidates.size) return undefined;
  const credential = hex(crypto.getRandomValues(new Uint8Array(32)));
  const secretHash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(credential))));
  const proposal = { grantId: crypto.randomUUID(), secretHash, attemptIds: [...candidates].slice(0, recoveryCandidateLimit) };
  await chrome.storage.session.set({ recoveryOffer: {
    ...proposal, studentId, tabId, windowId, credential, validUntil: Date.now() + 60_000,
  } });
  return proposal;
}

export async function activateRecovery(grant: z.infer<typeof monitoringRecoveryGrantSchema>, tabId: number, windowId: number) {
  const offer = offerSchema.parse((await chrome.storage.session.get("recoveryOffer")).recoveryOffer);
  if (offer.validUntil <= Date.now() || offer.tabId !== tabId || offer.windowId !== windowId ||
      grant.studentId !== offer.studentId || grant.connectionId !== offer.grantId || !offer.attemptIds.includes(grant.attemptId) ||
      Date.parse(grant.expiresAt) <= Date.now()) throw new Error("Recovery scope changed.");
  await chrome.storage.session.set({ recovery: { ...grant, credential: offer.credential } });
  await chrome.storage.session.remove("recoveryOffer");
}
