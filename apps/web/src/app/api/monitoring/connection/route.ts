import { appOrigin } from "../../../../server/supabase";
import { monitoringDatabase } from "../../../../server/monitoring/database";
import { checkPairingOrigin, redeemChallenge, readPairingBody } from "../../../../server/monitoring/pairing";

export async function POST(request: Request) {
  try {
    const extensionId = process.env.TORI_EXTENSION_ID ?? "";
    checkPairingOrigin(request, appOrigin(), extensionId, "extension");
    const input = await readPairingBody(request);
    const result = await redeemChallenge(monitoringDatabase(), input, extensionId);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Pairing unavailable. Request a fresh challenge from Tori." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
}
