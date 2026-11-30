import { authClient, appOrigin } from "../../../../server/supabase";
import { checkPairingOrigin, issueChallenge, readPairingBody } from "../../../../server/monitoring/pairing";
import { extensionIdSchema, pairingRequestSchema } from "@tori/contracts";

export async function POST(request: Request) {
  let failure = "Pairing server setup is incomplete. Configure TORI_EXTENSION_ID with the installed extension ID.";
  try {
    const extensionId = extensionIdSchema.parse(process.env.TORI_EXTENSION_ID);
    failure = "Pairing server origin is invalid. Configure TORI_ORIGIN as an exact allowed origin.";
    const origin = appOrigin();
    failure = "Pairing origin rejected. Open Tori at its configured TORI_ORIGIN (development: http://127.0.0.1:3000).";
    checkPairingOrigin(request, origin, extensionId, "website");
    failure = "Pairing requires valid class and activity IDs.";
    const input = pairingRequestSchema.parse(await readPairingBody(request));
    failure = "Pairing requires a verified student login. Sign in again and retry.";
    const db = await authClient();
    const { data: { user }, error } = await db.auth.getUser();
    if (error || !user?.email_confirmed_at) throw new Error("Verified login required.");
    failure = "Pairing denied by the database. Check student enrollment, quiz publication and pairing migration; wait one minute before retrying.";
    const result = await issueChallenge(db, input, extensionId);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: failure }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
}
