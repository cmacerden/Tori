import { handleExtensionRequest } from "./pairing";

const trusted = chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
  void trusted.then(() => handleExtensionRequest(message, sender)).then(
    status => respond({ ok: true, status }),
    () => respond({ ok: false, message: "Check extension setup and pair again from Tori." }),
  );
  return true;
});
chrome.runtime.onInstalled.addListener(() => { void chrome.storage.session.remove("binding"); });
