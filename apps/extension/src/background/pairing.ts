import { z } from "zod";
import {
  extensionPageRequestSchema, monitoringVersion, pairingCredentialSchema, monitoringContactResultSchema,
  type ExtensionStatus,
} from "@tori/contracts";
import { toriOrigin } from "../config";

const bindingSchema = z.object({
  credential: pairingCredentialSchema, tabId: z.number().int().nonnegative(), windowId: z.number().int().nonnegative(),
}).strict();
type Binding = z.infer<typeof bindingSchema>;
const popupCommand = z.object({ type: z.enum(["popup-status", "popup-clear"]) }).strict();
let pending: Promise<unknown> = Promise.resolve();

function unpaired(): ExtensionStatus {
  return { extensionId: chrome.runtime.id, ...monitoringVersion, state: "unpaired", expiresAt: null, readinessId: null, activityId: null, attemptId: null };
}

function status(binding: Binding, state: "ready" | "active", attemptId: string | null = null): ExtensionStatus {
  const { expiresAt, readinessId, activityId } = binding.credential;
  return { extensionId: chrome.runtime.id, ...monitoringVersion, state, expiresAt, readinessId, activityId, attemptId };
}

async function storedBinding() {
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

async function contact(binding: Binding) {
  const raw = await post("contact", { connectionId: binding.credential.connectionId, ...monitoringVersion }, binding.credential.credential);
  const parsed = monitoringContactResultSchema.safeParse(raw);
  if (!parsed.success || parsed.data.connectionId !== binding.credential.connectionId ||
    parsed.data.readinessId !== binding.credential.readinessId || parsed.data.studentId !== binding.credential.studentId ||
    parsed.data.activityId !== binding.credential.activityId) {
    await chrome.storage.session.remove("binding");
    throw new Error("Pair again from Tori.");
  }
  binding.credential.expiresAt = parsed.data.expiresAt;
  await chrome.storage.session.set({ binding });
  return status(binding, parsed.data.state, parsed.data.attemptId);
}

async function dispatch(message: unknown, sender: chrome.runtime.MessageSender): Promise<ExtensionStatus> {
  if (sender.id !== chrome.runtime.id) throw new Error("Unsupported sender.");
  if (sender.url === chrome.runtime.getURL("popup.html")) {
    const command = popupCommand.parse(message);
    if (command.type === "popup-clear") {
      await chrome.storage.session.remove("binding");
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
  const { command } = request;
  if (command.type === "clear") {
    if (!studentPage && !teacherPage && url.pathname !== "/login") throw new Error("Unsupported page.");
    await chrome.storage.session.remove("binding");
    return unpaired();
  }
  if (!studentPage) throw new Error("Unsupported page.");
  if (command.type === "pair") {
    if (url.pathname !== "/student/extension") throw new Error("Open extension setup.");
    // Forget previous account/tab state before accepting a new capability.
    await chrome.storage.session.remove("binding");
    const { challenge, studentId, activityId, protocolVersion, extensionVersion } = command.challenge;
    const credential = pairingCredentialSchema.parse(await post("connection", { challenge, studentId, activityId, protocolVersion, extensionVersion }));
    if (credential.studentId !== studentId || credential.activityId !== activityId) throw new Error("Pairing mismatch.");
    const binding = { credential, tabId: sender.tab.id, windowId: sender.tab.windowId };
    await chrome.storage.session.set({ binding });
    return status(binding, "ready");
  }
  const binding = await storedBinding();
  if (binding && binding.credential.studentId !== command.studentId) {
    await chrome.storage.session.remove("binding");
    return unpaired();
  }
  if (command.type === "identify" || !binding || binding.tabId !== sender.tab.id || binding.windowId !== sender.tab.windowId) return unpaired();
  return contact(binding);
}

// Serialize pair/contact/clear so an in-flight fetch cannot restore a logged-out token.
export function handleExtensionRequest(message: unknown, sender: chrome.runtime.MessageSender) {
  const result = pending.then(() => dispatch(message, sender));
  pending = result.catch(() => undefined);
  return result;
}
