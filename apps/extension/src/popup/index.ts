import { extensionStatusSchema } from "@tori/contracts";

const message = document.querySelector<HTMLElement>("#status")!;
const title = document.querySelector<HTMLElement>("#status-title")!;
const card = document.querySelector<HTMLElement>("#pairing-status")!;
const refresh = document.querySelector<HTMLButtonElement>("#refresh")!;
const forget = document.querySelector<HTMLButtonElement>("#forget")!;
document.querySelector<HTMLElement>("#extension-id")!.textContent = chrome.runtime.id;
document.querySelector<HTMLElement>("#version")!.textContent = `v${chrome.runtime.getManifest().version}`;

async function update(type: "popup-status" | "popup-clear") {
  refresh.disabled = forget.disabled = true;
  card.dataset.state = "checking";
  title.textContent = "Checking pairing…";
  message.textContent = "Confirming contact with Tori.";
  try {
    const result = await chrome.runtime.sendMessage({ type });
    if (!result?.ok) throw new Error("unavailable");
    const status = extensionStatusSchema.parse(result.status);
    card.dataset.state = status.state;
    title.textContent = status.state === "unpaired" ? "Not paired" : status.state === "ready" ? "Paired for readiness" : "Attempt contact confirmed";
    message.textContent = status.state === "unpaired" ? "Open Tori setup to connect this Chrome profile." :
      `Connection confirmed. Credential expires at ${new Date(status.expiresAt!).toLocaleTimeString()}.`;
    forget.disabled = status.state === "unpaired";
  } catch {
    card.dataset.state = "error";
    title.textContent = "Contact not confirmed";
    message.textContent = "Check Tori and your internet connection, then try again.";
    forget.disabled = false;
  } finally { refresh.disabled = false; }
}
refresh.addEventListener("click", () => { void update("popup-status"); });
forget.addEventListener("click", () => { void update("popup-clear"); });
void update("popup-status");
