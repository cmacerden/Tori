"use client";
import { useState } from "react";
import { pairingChallengeSchema, type PlayerActivity, type PlayerAttempt } from "@tori/contracts";
import { beginPlayerAttempt } from "../../server/attempts/actions";
import { requestExtension } from "./extension-bridge";
import { QuizPlayer } from "./player";

export function StudentExam({ studentId, activity, initial }: {
  studentId: string; activity: PlayerActivity; initial?: PlayerAttempt;
}) {
  const [attempt, setAttempt] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function begin() {
    setBusy(true); setMessage("Checking extension readiness…");
    try {
      const response = await fetch("/api/monitoring/pairing", {
        method: "POST", credentials: "same-origin", redirect: "error", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classId: activity.classId, activityId: activity.activityId }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error("Pairing unavailable. Check verified login, enrollment and extension setup.");
      const challenge = pairingChallengeSchema.parse(await response.json());
      if (challenge.studentId !== studentId || challenge.classId !== activity.classId || challenge.activityId !== activity.activityId) {
        throw new Error("Pairing identity changed. Reload this page.");
      }
      await requestExtension({ type: "pair", challenge });
      const readiness = await requestExtension({ type: "status", studentId });
      if (readiness.state !== "ready" || readiness.activityId !== activity.activityId || !readiness.readinessId) {
        throw new Error("Fresh extension readiness is required.");
      }
      const result = await beginPlayerAttempt({
        classId: activity.classId, activityId: activity.activityId, readinessId: readiness.readinessId,
      });
      if (result.error !== undefined) throw new Error(result.error);
      // Keep this document/tab: navigating to a new player tab would lose the target binding.
      setAttempt(result.data);
      try {
        const connected = await requestExtension({ type: "status", studentId });
        if (connected.state !== "active" || connected.attemptId !== result.data.attemptId) throw new Error();
        setMessage("");
      } catch {
        setMessage("The attempt was reserved, but extension contact is not confirmed. Keep this page open and check the connection; the server timer continues.");
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Start not confirmed. Retry to resume the same attempt."); }
    finally { setBusy(false); }
  }
  const canStart = activity.activeAttemptId !== null ||
    (activity.state === "published" && activity.attemptsUsed < activity.attemptLimit);
  return <>
    {message && <p className="message" role="status">{message}</p>}
    {attempt ? <QuizPlayer key={attempt.attemptId} initial={attempt} /> : <section className="card">
      <h1>{activity.title}</h1>
      <p>{activity.actualItemCount} questions · {activity.durationMinutes === null ? "Untimed" : `${activity.durationMinutes} minutes`} · {activity.attemptsUsed}/{activity.attemptLimit} attempts used</p>
      <h2>Before you begin</h2>
      <p>Use laptop Google Chrome with the required Tori extension. Keep this tab open. The timer starts on the server after readiness succeeds; refreshing resumes the same active attempt.</p>
      <p>During the attempt, tab/window departures and connection gaps are recorded. Five continuously observed seconds away becomes critical. No camera, microphone, screen recording or browsing history is collected. Flags do not determine cheating or grades.</p>
      <p>Answers autosave when connected. Offline drafts stay on this device for up to 24 hours; shared-device logout clears them. Late drafts go separately to teacher review and never replace submitted answers.</p>
      <div className="quiz-actions">
        <button className="button" disabled={busy || !canStart} onClick={() => { void begin(); }}>{busy ? "Checking readiness…" : activity.activeAttemptId ? "Check readiness and resume" : "Check readiness and start"}</button>
        {activity.latestAttemptId && <a className="button secondary" href={`/student/attempts/${activity.latestAttemptId}`}>View latest attempt</a>}
      </div>
      {!canStart && <p>No new attempts are available for this activity.</p>}
    </section>}
  </>;
}
