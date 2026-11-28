import { extensionIdSchema, monitoringBatchBytes, monitoringEventAckSchema, monitoringEventBatchSchema } from "@tori/contracts";
import { appOrigin } from "../../../../server/supabase";
import { monitoringDatabase } from "../../../../server/monitoring/database";
import { checkPairingOrigin, monitoringBearer, readPairingBody } from "../../../../server/monitoring/pairing";

const headers = { "Cache-Control": "no-store" };
function reject(status: number) {
  return Response.json({ error: "Monitoring batch not accepted." }, {
    status, headers: status === 429 ? { ...headers, "Retry-After": "60" } : headers,
  });
}

export async function POST(request: Request) {
  let failure = 403;
  try {
    const extensionId = extensionIdSchema.parse(process.env.TORI_EXTENSION_ID);
    checkPairingOrigin(request, appOrigin(), extensionId, "extension");
    const credential = monitoringBearer(request.headers.get("authorization"));
    failure = 400;
    const input = monitoringEventBatchSchema.parse(await readPairingBody(request, monitoringBatchBytes));
    failure = 503;
    const { data, error } = await monitoringDatabase().rpc(input.recovery ? "recover_monitoring_observations" : "ingest_monitoring_observations", {
      connection: input.connectionId, credential, target_extension: extensionId,
      protocol_version: input.protocolVersion, extension_version: input.extensionVersion, events: input.events,
      ...(input.overflow && { overflow: input.overflow }),
    });
    if (error) {
      return reject(error.code === "42501" ? 403 : error.code === "PT400" ? 400 :
        error.code === "PT409" ? 409 : error.code === "PT429" ? 429 : 503);
    }
    const ack = monitoringEventAckSchema.parse(data);
    const accepted = new Set(ack.acceptedIds);
    if (ack.connectionId !== input.connectionId.toLowerCase() || ack.acceptedIds.length !== input.events.length ||
        !input.events.every(event => accepted.has(event.id)) || ack.acceptedOverflow?.id !== input.overflow?.id ||
        ack.acceptedOverflow?.evictedCount !== input.overflow?.evictedCount) return reject(503);
    return Response.json(ack, { headers });
  } catch {
    return reject(failure);
  }
}
