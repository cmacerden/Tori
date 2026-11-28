import {
  initialState, interrupt, observe, observationExpiryMs, observerStateSchema, warningResult,
  escalateMs, settleMs, type Clock, type ObserverState,
} from "./focus-observer";
import { serializeExtensionWork, storedBinding, type Binding } from "./pairing";
import { deliverySchema } from "./event-queue";
import type { ObservationSignal } from "@tori/contracts";

const clock = (): Clock => ({ wall: Date.now(), mono: performance.now() });
type Trigger =
  | { kind: "sample" }
  | { kind: "focus"; windowId: number }
  | { kind: "tab"; tabId: number; windowId: number }
  | { kind: "tab-closed"; tabId: number }
  | { kind: "window-closed"; windowId: number };

async function sample(binding: Binding, trigger: Trigger): Promise<ObservationSignal[]> {
  const windows = await chrome.windows.getAll();
  const window = windows.find(item => item.id === binding.windowId);
  if (!window || (trigger.kind === "window-closed" && trigger.windowId === binding.windowId)) return ["window-closed"];
  const tabs = await chrome.tabs.query({ windowId: binding.windowId });
  const signals: ObservationSignal[] = [];
  const focused = trigger.kind === "focus" ? trigger.windowId === binding.windowId : window.focused;
  if (!focused || window.state === "minimized") signals.push("window-blurred");
  if (trigger.kind === "tab-closed" && trigger.tabId === binding.tabId) {
    signals.push("tab-closed");
  } else {
    const activeId = trigger.kind === "tab" ? trigger.tabId : tabs.find(tab => tab.active)?.id;
    if (!tabs.some(tab => tab.id === binding.tabId) || activeId !== binding.tabId) signals.push("tab-switched");
  }
  return signals;
}

// Register synchronously: MV3 must see wake-up listeners before asynchronous storage work.
export function startFocusObserver(trusted: Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let loadedConnection: string | undefined;
  let failed = false;
  function stopTimer() { clearTimeout(timer); timer = undefined; }

  async function warn(state: ObserverState): Promise<ObserverState> {
    let result: "accepted" | "denied" | "failed";
    try {
      if (await chrome.notifications.getPermissionLevel() !== "granted") result = "denied";
      else {
        await chrome.notifications.create(state.departure!.id, {
          type: "basic", iconUrl: chrome.runtime.getURL("icons/icon-128.png"),
          title: "Return to your Tori exam", message: "Time away is recorded. Five continuous seconds becomes a critical event.",
        });
        result = "accepted"; // API acceptance is not evidence that the student saw an alert.
      }
    } catch { result = "failed"; }
    return warningResult(state, clock(), result);
  }

  function refresh(trigger: Trigger = { kind: "sample" }): Promise<void> {
    let now = clock();
    return serializeExtensionWork(async () => {
      await trusted;
      const current = clock();
      const delayed = current.mono - now.mono > 2_000;
      if (delayed) { now = current; trigger = { kind: "sample" }; }
      stopTimer();
      const stored = (await chrome.storage.local.get("observer")).observer;
      const parsed = observerStateSchema.safeParse(stored);
      let previous = parsed.success ? parsed.data : null;
      if (stored !== undefined && (!previous || now.wall - previous.last.wall > observationExpiryMs)) {
        await chrome.storage.local.remove("observer");
        previous = null;
      }
      if (previous) {
        const observations = previous.observations.filter(event => now.wall - Date.parse(event.observedAt) <= observationExpiryMs);
        const overflow = previous.overflow.filter(item => now.wall - item.updatedAt <= observationExpiryMs);
        if (observations.length !== previous.observations.length || overflow.length !== previous.overflow.length) {
          previous = { ...previous, observations, overflow };
          await chrome.storage.local.set({ observer: previous });
        }
      }
      const binding = await storedBinding();
      if (!binding?.active || Date.parse(binding.credential.expiresAt) <= now.wall) { loadedConnection = undefined; return; }
      if ((trigger.kind === "tab" && trigger.windowId !== binding.windowId) ||
          (trigger.kind === "tab-closed" && trigger.tabId !== binding.tabId) ||
          (trigger.kind === "window-closed" && trigger.windowId !== binding.windowId)) {
        trigger = { kind: "sample" };
      }
      const context = {
        studentId: binding.credential.studentId, activityId: binding.credential.activityId,
        connectionId: binding.credential.connectionId, ...binding.active,
      };
      const sameAttempt = previous?.context.studentId === context.studentId &&
        previous.context.activityId === context.activityId && previous.context.attemptId === context.attemptId &&
        previous.context.monitoringSessionId === context.monitoringSessionId;
      let state = sameAttempt ? previous! : {
        ...initialState(context, binding.tabId, binding.windowId, now),
        ...(previous?.context.studentId === context.studentId ? {
          observations: previous.observations, overflow: previous.overflow,
          sequence: previous.sequence, droppedEvents: previous.droppedEvents,
        } : {}),
      };
      const resuming = sameAttempt && (loadedConnection !== context.connectionId ||
        state.context.connectionId !== context.connectionId || state.tabId !== binding.tabId || state.windowId !== binding.windowId);
      state = { ...state, context, tabId: binding.tabId, windowId: binding.windowId };
      if (resuming || failed || delayed) state = interrupt(state, now, resuming, now.wall < state.last.wall);
      const previousDeparture = state.departure?.id;
      state = observe(state, await sample(binding, trigger), now,
        trigger.kind === "focus" && trigger.windowId === chrome.windows.WINDOW_ID_NONE ||
        trigger.kind === "sample");
      const shouldWarn = state.departure && state.departure.id !== previousDeparture;
      if (shouldWarn) state = warningResult(state, now, "attempted");
      await chrome.storage.local.set({ observer: state });
      loadedConnection = context.connectionId;
      failed = false;
      if (shouldWarn) {
        state = await warn(state);
        await chrome.storage.local.set({ observer: state });
      }
      const delivery = deliverySchema.safeParse((await chrome.storage.session.get("delivery")).delivery);
      const interrupted = delivery.success && delivery.data.connectionId === context.connectionId &&
        (delivery.data.failures > 0 || delivery.data.blocked);
      await chrome.action.setBadgeText({ text: interrupted ? "!" : "" });
      const delay = state.blur ? Math.max(1, settleMs - (now.mono - state.blur.mono)) :
        state.departure ? Math.min(1_000, state.departure.critical ? 1_000 : Math.max(1, escalateMs - (now.mono - state.departure.at.mono))) :
        Date.parse(binding.credential.expiresAt) - Date.now();
      timer = setTimeout(() => safeRefresh(), Math.min(2_147_483_647, Math.max(1, delay)));
    }).catch(async error => {
      failed = true;
      stopTimer();
      // Never continue as though observations were durable after a failed storage/API operation.
      await chrome.action.setBadgeText({ text: "!" }).catch(() => undefined);
      throw error;
    });
  }
  function safeRefresh(trigger?: Trigger) { void refresh(trigger).catch(() => undefined); }
  chrome.tabs.onActivated.addListener(({ tabId, windowId }) => safeRefresh({ kind: "tab", tabId, windowId }));
  chrome.tabs.onRemoved.addListener(tabId => safeRefresh({ kind: "tab-closed", tabId }));
  chrome.windows.onFocusChanged.addListener(windowId => safeRefresh({ kind: "focus", windowId }));
  // Minimize/restore may change bounds without emitting a focus change on Windows.
  chrome.windows.onBoundsChanged.addListener(() => safeRefresh());
  chrome.windows.onRemoved.addListener(windowId => safeRefresh({ kind: "window-closed", windowId }));
  void trusted.then(() => safeRefresh()).catch(() => undefined);
  return { refresh };
}
