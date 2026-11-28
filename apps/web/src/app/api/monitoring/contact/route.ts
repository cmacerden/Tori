import { appOrigin } from "../../../../server/supabase";
import { monitoringDatabase } from "../../../../server/monitoring/database";
import { checkPairingOrigin, contactConnection, MonitoringContactDenied, readPairingBody } from "../../../../server/monitoring/pairing";
import { extensionIdSchema, monitoringContactSchema } from "@tori/contracts";

export async function POST(request: Request) {
  let failure = "Pairing server setup is incomplete. Configure TORI_EXTENSION_ID with the installed extension ID.";
  let status = 403;
  try {
    const extensionId = extensionIdSchema.parse(process.env.TORI_EXTENSION_ID);
    failure = "Pairing origin rejected. Reload Tori and the extension, then retry.";
    checkPairingOrigin(request, appOrigin(), extensionId, "extension");
    failure = "Invalid connection contact request.";
    const input = monitoringContactSchema.parse(await readPairingBody(request));
    status = 503;
    failure = "Monitoring server credential is not configured. Set SUPABASE_SERVICE_ROLE_KEY privately on the web server.";
    const db = monitoringDatabase();
    failure = "Monitoring contact is temporarily unavailable. Try again.";
    const result = await contactConnection(db, input, request.headers.get("authorization"), extensionId);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof MonitoringContactDenied) {
      status = 403;
      failure = "Connection denied by the database. Pair again from Tori.";
    }
    return Response.json({ error: failure }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
