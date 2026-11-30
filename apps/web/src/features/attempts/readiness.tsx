"use client";
import { useState } from "react";
import { monitoringRecoveryGrantSchema, pairingChallengeSchema } from "@tori/contracts";
import { requestExtension } from "./extension-bridge";

export function ReadinessCheck({ studentId, target }: {
  studentId: string; target?: { classId: string; activityId: string };
}) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("Check whether this Chrome profile can reach the extension.");
  const [failed, setFailed] = useState(false);

  async function check(action: "status" | "pair" | "clear" | "recover") {
    if (action === "pair" && !target) {
      setFailed(true);
      setFeedback("Choose an activity context below first. Pairing requires both a class ID and an activity ID.");
      return;
    }
    setBusy(true);
    setFailed(false);
    setFeedback(action === "recover" ? "Checking for queued events…" :
      action === "pair" ? "Requesting authenticated pairing…" : "Checking the extension…");
    try {
      if (action === "recover") {
        const { recoveryProposal } = await requestExtension({ type: "prepare-recovery", studentId });
        if (!recoveryProposal) {
          setFeedback("No queued events for this account in this Chrome profile.");
          return;
        }
        const response = await fetch("/api/monitoring/recovery", {
          method: "POST", credentials: "same-origin", redirect: "error", cache: "no-store",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify(recoveryProposal),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(typeof body?.error === "string" && body.error.length <= 240 ?
            body.error : "Recovery unavailable. Check that the attempt ended within 24 hours, then try again.");
        }
        const grant = monitoringRecoveryGrantSchema.parse(await response.json());
        if (grant.studentId !== studentId) throw new Error("Account changed. Reload Tori before retrying.");
        await requestExtension({ type: "recover", grant });
        setFeedback("Recovery queued in Chrome. This does not change your submission.");
        return;
      }
      let status;
      if (action === "pair" && target) {
        const response = await fetch("/api/monitoring/pairing", {
          method: "POST", credentials: "same-origin", redirect: "error", cache: "no-store",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify(target),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(typeof body?.error === "string" && body.error.length <= 240 ?
            body.error : "Pairing unavailable. Check enrollment, server setup and your login.");
        }
        const challenge = pairingChallengeSchema.parse(await response.json());
        if (challenge.studentId !== studentId || challenge.classId !== target.classId || challenge.activityId !== target.activityId) {
          throw new Error("Pairing identity changed. Reload Tori before trying again.");
        }
        status = await requestExtension({ type: "pair", challenge });
      } else {
        status = await requestExtension(action === "clear" ? { type: "clear" } : { type: "status", studentId });
      }
      setFeedback(status.state === "unpaired" ?
        `Extension ${status.extensionVersion} is responding. ${action === "clear" ? "This device's pairing was forgotten." : "Not paired to an attempt in this tab."}` :
        `Last contact confirmed: ${status.state === "ready" ? "paired for readiness" : "attempt connected"}. Credential expires ${new Date(status.expiresAt!).toLocaleTimeString()}. This does not prove monitoring coverage.`);
    } catch (error) {
      setFailed(true);
      setFeedback(error instanceof Error && !error.name.startsWith("Zod") ? error.message : "Pairing unavailable. Reload Tori and check extension setup.");
    } finally { setBusy(false); }
  }

  return <section className="extension-readiness" aria-labelledby="readiness-heading">
    <h2 id="readiness-heading">Check your connection</h2>
    <p>Use the same Chrome profile you will use for your quiz. These controls never start, submit or end an exam.</p>
    <div className="quiz-actions">
      <button className="button" disabled={busy} onClick={() => { void check("status"); }}>Check extension</button>
      <button className="button" disabled={busy} onClick={() => { void check("pair"); }}>Pair for readiness</button>
      <button className="button secondary" disabled={busy} onClick={() => { void check("recover"); }}>Recover queued events</button>
      <button className="button secondary" disabled={busy} onClick={() => { void check("clear"); }}>Forget pairing</button>
    </div>
    <p role="status" aria-live="polite" className={`message${failed ? " error" : ""}`}>{feedback}</p>
    {!target && <details className="extension-advanced"><summary>Advanced testing options</summary><form action="/student/extension" method="get">
      <p>Enter test-fixture IDs to pair without an activity link. This does not start an exam or bypass enrollment checks.</p>
      <label htmlFor="pairing-class">Class ID</label>
      <input id="pairing-class" name="classId" required maxLength={36} aria-describedby="pairing-context-help" />
      <label htmlFor="pairing-activity">Activity ID</label>
      <input id="pairing-activity" name="activityId" required maxLength={36} aria-describedby="pairing-context-help" />
      <p id="pairing-context-help">Both IDs must be valid UUIDs. Load the context, then select Pair for readiness.</p>
      <button className="button secondary" type="submit">Use activity context</button>
    </form></details>}
  </section>;
}
