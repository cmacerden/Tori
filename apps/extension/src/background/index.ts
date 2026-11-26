import { handleExtensionRequest, serializeExtensionWork } from "./pairing";
import { startFocusObserver } from "./focus-chrome";

const trusted = Promise.all([
  chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }),
  chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }),
]).then(() => undefined);
const observer = startFocusObserver(trusted);
chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
  void trusted.then(() => handleExtensionRequest(message, sender)).then(async status => {
    await observer.refresh();
    return status;
  }).then(
    status => respond({ ok: true, status }),
    () => respond({ ok: false, message: "Check extension setup and pair again from Tori." }),
  );
  return true;
});
chrome.runtime.onInstalled.addListener(() => {
  void trusted.then(() => serializeExtensionWork(() => chrome.storage.session.remove("binding"))).catch(() => undefined);
});
