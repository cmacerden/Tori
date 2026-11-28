import { extensionIdSchema, monitoringRecoveryGrantSchema, monitoringRecoveryProposalSchema } from "@tori/contracts";
import { appOrigin, authClient } from "../../../../server/supabase";
import { checkPairingOrigin, readPairingBody } from "../../../../server/monitoring/pairing";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  let failure = 403;
  try {
    const extensionId = extensionIdSchema.parse(process.env.TORI_EXTENSION_ID);
    checkPairingOrigin(request, appOrigin(), extensionId, "website");
    const proposal = monitoringRecoveryProposalSchema.parse(await readPairingBody(request));
    const db = await authClient();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError || !user?.email_confirmed_at) throw new Error();
    failure = 503;
    const { data, error } = await db.rpc("register_monitoring_recovery", {
      grant_id: proposal.grantId, secret_hash: proposal.secretHash,
      candidate_attempts: proposal.attemptIds, target_extension: extensionId,
    });
    if (error) {
      failure = typeof error === "object" && "code" in error && ["42501", "PT429"].includes(String(error.code)) ? 403 : 503;
      throw new Error();
    }
    const grant = monitoringRecoveryGrantSchema.parse(data);
    if (grant.studentId !== user.id || grant.connectionId !== proposal.grantId || !proposal.attemptIds.includes(grant.attemptId)) {
      failure = 403;
      throw new Error();
    }
    return Response.json(grant, { headers });
  } catch {
    return Response.json({
      error: failure === 503 ? "Recovery is temporarily unavailable. Try again in a few seconds." :
        "No eligible ended attempt could be confirmed for recovery. Check that it ended within 24 hours, then try again.",
    }, { status: failure, headers });
  }
}
