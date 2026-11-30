import { appOrigin } from "../../../../server/supabase";
import { monitoringDatabase } from "../../../../server/monitoring/database";
import { checkPairingOrigin, redeemChallenge, readPairingBody } from "../../../../server/monitoring/pairing";
import { extensionIdSchema, pairingRedemptionSchema } from "@tori/contracts";

export async function POST(request: Request) {
  let failure = "Pairing server setup is incomplete. Configure TORI_EXTENSION_ID with the installed extension ID.";
  try {
    const extensionId = extensionIdSchema.parse(process.env.TORI_EXTENSION_ID);
    failure = "Pairing origin rejected. Reload Tori and the extension, then retry.";
    checkPairingOrigin(request, appOrigin(), extensionId, "extension");
    failure = "Invalid pairing redemption request.";
    const input = pairingRedemptionSchema.parse(await readPairingBody(request));
    failure = "Monitoring server credential is not configured. Set SUPABASE_SERVICE_ROLE_KEY privately on the web server.";
    const db = monitoringDatabase();
    failure = "Pairing denied by the database. Request a fresh challenge from Tori; wait a minute if you retried.";
    const result = await redeemChallenge(db, input, extensionId);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: failure }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
}
