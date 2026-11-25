import {
  extensionPageRequestSchema, extensionPageReplySchema, type ExtensionCommand, type ExtensionStatus,
} from "@tori/contracts";

export function requestExtension(command: ExtensionCommand, timeoutMs = 12_000): Promise<ExtensionStatus> {
  const request = extensionPageRequestSchema.parse({
    channel: "tori:request", requestId: crypto.randomUUID(), protocolVersion: 1, command,
  });
  return new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timeout); window.removeEventListener("message", receive); };
    const receive = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const reply = extensionPageReplySchema.safeParse(event.data);
      if (!reply.success || reply.data.requestId !== request.requestId) return;
      cleanup();
      if (reply.data.ok) resolve(reply.data.status);
      else reject(new Error(reply.data.message));
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Install or reload the Tori extension, then reload this tab."));
    }, timeoutMs);
    window.addEventListener("message", receive);
    try { window.postMessage(request, window.location.origin); }
    catch (error) { cleanup(); reject(error); }
  });
}
