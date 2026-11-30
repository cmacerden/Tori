import { z } from "zod";
import {
  extensionPageRequestSchema, monitoringVersion, pairingCredentialSchema, monitoringContactResultSchema,
  type ExtensionStatus,
} from "@tori/contracts";
import { toriOrigin } from "../config";
import { activateRecovery, clearRecovery, prepareRecovery } from "./recovery";

const bindingSchema = z.object({
  credential: pairingCredentialSchema, tabId: z.number().int().nonnegative(), windowId: z.number().int().nonnegative(),
  active: z.object({ attemptId: z.uuid(), monitoringSessionId: z.uuid() }).strict().nullable().default(null),
}).strict();
export type Binding = z.infer<typeof bindingSchema>;
const popupCommand = z.object({ type: z.enum(["popup-status", "popup-clear"]) }).strict();
const journalOwnerSchema = z.object({ context: z.object({ studentId: z.uuid() }) });
let pending: Promise<unknown> = Promise.resolve();

export async function forgetPairing() {
  await chrome.storage.session.remove("binding");
  await chrome.storage.session.remove("delivery");
  await clearRecovery();
  await chrome.storage.local.remove("observer");
}

function unpaired(): ExtensionStatus {
  return { extensionId: chrome.runtime.id, ...monitoringVersion, state: "unpaired", expiresAt: null, readinessId: null, activityId: null, attemptId: null };
}

function status(binding: Binding, state: "ready" | "active", attemptId: string | null = null): ExtensionStatus {
  const { expiresAt, readinessId, activityId } = binding.credential;
  return { extensionId: chrome.runtime.id, ...monitoringVersion, state, expiresAt, readinessId, activityId, attemptId };
}

export async function storedBinding() {
  const stored = await chrome.storage.session.get("binding");
  const parsed = bindingSchema.safeParse(stored.binding);
  if (parsed.success) return parsed.data;
  if (stored.binding !== undefined) await chrome.storage.session.remove("binding");
  return null;
}

async function post(path: "connection" | "contact", body: unknown, credential?: string) {
  const response = await fetch(`${toriOrigin}/api/monitoring/${path}`, {
    method: "POST", credentials: "omit", redirect: "error", cache: "no-store",
    headers: { "Content-Type": "application/json", ...(credential ? { Authorization: `Bearer ${credential}` } : {}) },
    body: JSON.stringify(body), signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 401 || response.status === 403) {
    await chrome.storage.session.remove("binding");
    throw new Error("Pair again from Tori.");
  }
  if (!response.ok) throw new Error("Tori could not be reached.");
  return response.json();
}

export function validateContact(binding: Binding, raw: unknown) {
  const parsed = monitoringContactResultSchema.safeParse(raw);
  if (!parsed.success || parsed.data.connectionId !== binding.credential.connectionId ||
    parsed.data.readinessId !== binding.credential.readinessId || parsed.data.studentId !== binding.credential.studentId ||
    parsed.data.activityId !== binding.credential.activityId ||
    (binding.active && (parsed.data.state !== "active" || parsed.data.attemptId !== binding.active.attemptId ||
      parsed.data.monitoringSessionId !== binding.active.monitoringSessionId))) {
    throw new Error("Pair again from Tori.");
  }
  return parsed.data;
}

async function contact(binding: Binding) {
  const raw = await post("contact", { connectionId: binding.credential.connectionId, ...monitoringVersion }, binding.credential.credential);
  let result;
  try { result = validateContact(binding, raw); } catch {
    await chrome.storage.session.remove("binding");
    throw new Error("Pair again from Tori.");
  }
  if (!binding.active || Date.parse(result.expiresAt) > Date.parse(binding.credential.expiresAt)) {
    binding.credential.expiresAt = result.expiresAt;
  }
  binding.active = result.state === "active"
    ? { attemptId: result.attemptId, monitoringSessionId: result.monitoringSessionId } : null;
  await chrome.storage.session.set({ binding });
  return status(binding, result.state, result.attemptId);
}

async function dispatch(message: unknown, sender: chrome.runtime.MessageSender): Promise<ExtensionStatus> {
  if (sender.id !== chrome.runtime.id) throw new Error("Unsupported sender.");
  if (sender.url === chrome.runtime.getURL("popup.html")) {
    const command = popupCommand.parse(message);
    if (command.type === "popup-clear") {
      await forgetPairing();
      return unpaired();
    }
    const binding = await storedBinding();
    return binding ? contact(binding) : unpaired();
  }

  const request = extensionPageRequestSchema.parse(message);
  const url = new URL(sender.url ?? "");
  if (url.origin !== toriOrigin || sender.origin !== toriOrigin || sender.frameId !== 0 ||
    sender.tab?.id === undefined || sender.tab.windowId === undefined) throw new Error("Unsupported page.");
  const studentPage = url.pathname === "/student" || url.pathname.startsWith("/student/");
  const teacherPage = url.pathname === "/teacher" || url.pathname.startsWith("/teacher/");
  const playerPath = /^\/student\/classes\/([^/]+)\/activities\/([^/]+)$/.exec(url.pathname);
  const playerTarget = playerPath && z.object({ classId: z.uuid(), activityId: z.uuid() }).safeParse({
    classId: playerPath[1], activityId: playerPath[2],
  });
  const { command } = request;
  if (command.type === "clear") {
    if (!studentPage && !teacherPage && url.pathname !== "/login") throw new Error("Unsupported page.");
    await forgetPairing();
    return unpaired();
  }
  if (!studentPage) throw new Error("Unsupported page.");
  if (command.type === "prepare-recovery" || command.type === "recover") {
    if (url.pathname !== "/student/extension") throw new Error("Open extension setup.");
    if (command.type === "prepare-recovery") {
      const recoveryProposal = await prepareRecovery(command.studentId, sender.tab.id, sender.tab.windowId);
      return { ...unpaired(), ...(recoveryProposal && { recoveryProposal }) };
    }
    await activateRecovery(command.grant, sender.tab.id, sender.tab.windowId);
    return unpaired();
  }
  if (command.type === "pair") {
    if (url.pathname !== "/student/extension" && !playerTarget?.success) throw new Error("Open extension setup or an exam.");
    if (playerTarget?.success && (command.challenge.classId !== playerTarget.data.classId ||
      command.challenge.activityId !== playerTarget.data.activityId)) throw new Error("Exam pairing mismatch.");
    // Preserve only this student's unacknowledged observations for same-attempt recovery.
    const previous = journalOwnerSchema.safeParse((await chrome.storage.local.get("observer")).observer);
    if (!previous.success || previous.data.context.studentId !== command.challenge.studentId) {
      await clearRecovery();
      await chrome.storage.local.remove("observer");
    }
    await chrome.storage.session.remove("binding");
    const { challenge, studentId, activityId, protocolVersion, extensionVersion } = command.challenge;
    const credential = pairingCredentialSchema.parse(await post("connection", { challenge, studentId, activityId, protocolVersion, extensionVersion }));
    if (credential.studentId !== studentId || credential.activityId !== activityId) throw new Error("Pairing mismatch.");
    const binding = { credential, tabId: sender.tab.id, windowId: sender.tab.windowId, active: null };
    await chrome.storage.session.set({ binding });
    return status(binding, "ready");
  }
  const binding = await storedBinding();
  const journal = journalOwnerSchema.safeParse((await chrome.storage.local.get("observer")).observer);
  if ((binding && binding.credential.studentId !== command.studentId) ||
      (journal.success && journal.data.context.studentId !== command.studentId)) {
    await forgetPairing();
    return unpaired();
  }
  if (command.type === "identify" || !binding || binding.tabId !== sender.tab.id || binding.windowId !== sender.tab.windowId) return unpaired();
  if (playerTarget?.success && binding.credential.activityId !== playerTarget.data.activityId) return unpaired();
  return contact(binding);
}

// Serialize pair/contact/clear so an in-flight fetch cannot restore a logged-out token.
export function handleExtensionRequest(message: unknown, sender: chrome.runtime.MessageSender) {
  return serializeExtensionWork(() => dispatch(message, sender));
}

export function serializeExtensionWork<T>(work: () => Promise<T>): Promise<T> {
  const result = pending.then(work);
  pending = result.catch(() => undefined);
  return result;
}
