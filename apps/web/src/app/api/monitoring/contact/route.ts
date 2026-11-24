import { appOrigin } from "../../../../server/supabase";
import { monitoringDatabase } from "../../../../server/monitoring/database";
import { checkPairingOrigin, contactConnection, readPairingBody } from "../../../../server/monitoring/pairing";

export async function POST(request: Request) {
  try {
    const extensionId = process.env.TORI_EXTENSION_ID ?? "";
    checkPairingOrigin(request, appOrigin(), extensionId, "extension");
    const input = await readPairingBody(request);
    const result = await contactConnection(monitoringDatabase(), input, request.headers.get("authorization"), extensionId);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Connection unavailable. Pair again from Tori." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
}
