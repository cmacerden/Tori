import { extensionPageRequestSchema, extensionPageReplySchema } from "@tori/contracts";
import { toriOrigin } from "../config";

if (location.origin === toriOrigin && window === window.top) {
  window.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== window || event.origin !== toriOrigin) return;
    const parsed = extensionPageRequestSchema.safeParse(event.data);
    if (!parsed.success) return;
    const { requestId } = parsed.data;
    void chrome.runtime.sendMessage(parsed.data).then(result => {
      const reply = extensionPageReplySchema.parse({
        channel: "tori:response", requestId, protocolVersion: 1, ...result,
      });
      window.postMessage(reply, toriOrigin);
    }).catch(() => {
      window.postMessage({
        channel: "tori:response", requestId, protocolVersion: 1, ok: false,
        message: "Reload this Tori tab after installing or updating the extension.",
      }, toriOrigin);
    });
  });
  const clear = () => {
    void chrome.runtime.sendMessage({
      channel: "tori:request", requestId: crypto.randomUUID(), protocolVersion: 1, command: { type: "clear" },
    }).catch(() => undefined);
  };
  if (location.pathname === "/login") clear();
  document.addEventListener("submit", event => {
    if (event.target instanceof HTMLFormElement && event.target.hasAttribute("data-tori-logout")) clear();
  }, true);
}
