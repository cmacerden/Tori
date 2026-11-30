import { handleExtensionRequest, serializeExtensionWork } from "./pairing";
import { startFocusObserver } from "./focus-chrome";
import { startEventDelivery } from "./event-queue";
import { clearRecovery } from "./recovery";

const trusted = Promise.all([
  chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }),
  chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }),
]).then(() => undefined);
const observer = startFocusObserver(trusted);
const delivery = startEventDelivery(trusted, () => observer.refresh());
chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
  void trusted.then(() => handleExtensionRequest(message, sender)).then(async status => {
    await observer.refresh();
    void delivery.refresh();
    return status;
  }).then(
    status => respond({ ok: true, status }),
    () => respond({ ok: false, message: "Check extension setup and pair again from Tori." }),
  );
  return true;
});
chrome.runtime.onInstalled.addListener(() => {
  void trusted.then(() => serializeExtensionWork(async () => {
    await chrome.storage.session.remove("binding");
    await chrome.storage.session.remove("delivery");
    await clearRecovery();
  })).catch(() => undefined);
});
