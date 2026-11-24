import { authClient, appOrigin } from "../../../../server/supabase";
import { checkPairingOrigin, issueChallenge, readPairingBody } from "../../../../server/monitoring/pairing";

export async function POST(request: Request) {
  try {
    const extensionId = process.env.TORI_EXTENSION_ID ?? "";
    checkPairingOrigin(request, appOrigin(), extensionId, "website");
    const input = await readPairingBody(request);
    const db = await authClient();
    const { data: { user }, error } = await db.auth.getUser();
    if (error || !user?.email_confirmed_at) throw new Error("Verified login required.");
    const result = await issueChallenge(db, input, extensionId);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Pairing unavailable. Check your login and extension setup." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
}
