"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { PlayerAttempt } from "@tori/contracts";
import { endPlayerAttempt, refreshPlayerAttempt, savePlayerAnswers } from "../../server/attempts/actions";
import { AnswerFields } from "./answer-fields";
import { PlayerSession } from "./player-session";
import { remainingSeconds } from "./player-state";
import { requestExtension } from "./extension-bridge";

function Owl({ asleep }: { asleep: boolean }) {
  return <svg width="36" height="32" viewBox="0 0 36 32" aria-hidden="true" focusable="false">
    <path d="M4 4 11 8Q18 3 25 8L32 4V21Q30 30 18 30T4 21Z" fill="none" stroke="currentColor" strokeWidth="2" />
    {asleep ? <path d="m9 17 5 2 4-2m2 0 4 2 5-2" fill="none" stroke="currentColor" strokeWidth="2" /> :
      <><circle cx="12" cy="17" r="3" fill="currentColor" /><circle cx="24" cy="17" r="3" fill="currentColor" /></>}
    <path d="m16 23 2 3 2-3" fill="currentColor" />
  </svg>;
}

export function QuizPlayer({ initial }: { initial: PlayerAttempt }) {
  const [session] = useState(() => new PlayerSession(initial, {
    save: savePlayerAnswers, refresh: refreshPlayerAttempt, end: endPlayerAttempt,
    // A server contact denial stops observation but preserves unsent monitoring records.
    ended: () => { void requestExtension({ type: "status", studentId: initial.studentId }).catch(() => undefined); },
  }));
  const view = useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  const [confirmation, setConfirmation] = useState<"submit" | "student_stop" | null>(null);
  useEffect(() => {
    let storage: Storage | undefined;
    try { storage = localStorage; } catch { /* The session reports unavailable storage. */ }
    session.mount(storage);
    const tick = setInterval(() => session.tick(), 1000);
    const refresh = setInterval(() => { void session.refresh(); }, 10_000);
    const online = () => { void session.refresh(); };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (session.snapshot().dirty || session.snapshot().attempt.state === "in_progress") {
        event.preventDefault();
      }
    };
    const logout = (event: Event) => {
      if (event.target instanceof HTMLFormElement && event.target.hasAttribute("data-tori-logout")) session.dispose();
    };
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("submit", logout, true);
    return () => {
      clearInterval(tick); clearInterval(refresh); session.dispose();
      window.removeEventListener("online", online); window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("submit", logout, true);
    };
  }, [session]);
  const { attempt } = view;
  const ended = attempt.state !== "in_progress";
  const seconds = remainingSeconds(attempt.deadlineAt, view.serverNow);
  const locked = ended || seconds === 0 || view.busy || !view.ready;
  const interrupted = !ended && (!attempt.lastContactAt || view.serverNow - Date.parse(attempt.lastContactAt) > 30_000);
  const minutes = seconds === null ? null : Math.floor(seconds / 60);
  const states = { in_progress: "In progress", submitted: "Submitted", timed_out: "Time ended", student_stopped: "Stopped — incomplete", teacher_ended: "Teacher ended — incomplete" };
  return <article className="exam-player" style={{ borderTop: `4px solid ${attempt.snapshot.theme}` }}>
    <header className="card exam-toolbar">
      <div><p className="eyebrow">ATTEMPT {attempt.attemptNumber}</p><h1>{attempt.snapshot.title}</h1></div>
      <div>
        <p className="monitoring-status"><Owl asleep={ended} /><span>{ended ? "Tori asleep · Monitoring ended" : "Tori awake · Monitoring session active"}</span></p>
        <p>{states[attempt.state]}</p>
        <p role="timer" aria-label="Time remaining">{seconds === null ? "Untimed" : `${minutes}:${String(seconds % 60).padStart(2, "0")} remaining`}</p>
      </div>
    </header>
    {interrupted && <p className="message error" role="status">Monitoring connection interrupted. Cause unknown; the exam continues. This is not a misconduct verdict.</p>}
    {seconds === 0 && !ended && <p className="message" role="status">Checking the server deadline. Answer editing is paused; saved answers remain on the server.</p>}
    <p className="message" role="status">{view.message}</p>
    {view.storageError && <p className="message error" role="alert">{view.storageError}</p>}
    {view.conflict && <section className="card" aria-label="Answer conflict">
      <h2>Choose which answer copy to keep</h2>
      <p>Your local answers are still shown below. {view.conflictNeedsRefresh ? "Refresh server status before choosing a copy." : "The server copy was loaded; it has not been overwritten."}</p>
      <details><summary>Review server answers</summary><pre className="grade-answer">{JSON.stringify(attempt.answers, null, 2)}</pre></details>
      <div className="quiz-actions">
        <button className="button secondary" disabled={view.conflictNeedsRefresh} onClick={() => session.useServerCopy()}>Use server answers</button>
        <button className="button" disabled={view.conflictNeedsRefresh} onClick={() => session.keepLocalCopy()}>Keep local answers</button>
      </div>
    </section>}
    {ended && <p className="message">Monitoring ended. {view.dirty || view.recovered ? "The local draft shown below is not your submitted answer copy." :
      "These are your server-saved answers."} Pending or unreleased scores are not shown here.</p>}
    {attempt.snapshot.sections.map(section => <section className="card exam-section" key={section.id}>
      <h2>{section.heading}</h2>
      {section.items.map(item => <fieldset className="preview-question" key={item.question.id} disabled={locked}>
        <legend>{item.question.prompt} · {item.points / 100} points</legend>
        <AnswerFields question={item.question} value={view.answers[item.question.id] ?? null}
          onChange={value => session.edit(item.question.id, value)} prefix={attempt.attemptId} />
        {!locked && <button className="button secondary" onClick={() => session.edit(item.question.id, null)}>Clear answer</button>}
      </fieldset>)}
    </section>)}
    <footer className="card">
      <p>{view.dirty ? "Unsaved local answers." : view.recovered ? "Recovered draft sent separately." : "No unsaved changes."}</p>
      {ended && (view.dirty || view.recovered) && <details><summary>Review submitted server answers</summary><pre>{JSON.stringify(attempt.answers, null, 2)}</pre></details>}
      {ended && <div className="quiz-actions">
        <a className="button secondary" href={`/student/classes/${attempt.classId}/activities/${attempt.activityId}`}>Back to exam details</a>
        <a className="button secondary" href={`/student/extension?classId=${attempt.classId}&activityId=${attempt.activityId}`}>Recover queued monitoring events</a>
      </div>}
      <div className="quiz-actions">
        {!ended && <button className="button secondary" disabled={view.busy || view.conflict || !view.ready} onClick={() => { void session.save(); }}>Save now</button>}
        <button className="button secondary" disabled={view.busy} onClick={() => { void session.refresh(); }}>Refresh server status</button>
        {!ended && <button className="button" disabled={locked || view.conflict} onClick={() => setConfirmation("submit")}>Submit quiz</button>}
        {!ended && attempt.deadlineAt === null && <button className="button secondary" disabled={view.busy} onClick={() => setConfirmation("student_stop")}>Stop without submitting</button>}
        {ended && view.dirty && seconds === 0 && <button className="button" disabled={view.busy || view.conflict} onClick={() => { void session.save(); }}>Send recovered draft for review</button>}
      </div>
      {confirmation && !ended && <section aria-label="Confirm ending attempt">
        <h2>{confirmation === "submit" ? "Submit this quiz?" : "Stop without submitting?"}</h2>
        <p>{confirmation === "submit" ? "Your answers must save successfully before submission. Blank answers are allowed. You cannot edit after submission." :
          "This ends monitoring, marks the work incomplete, and consumes this attempt. It is not a submission."}</p>
        <div className="quiz-actions">
          <button className="button" disabled={view.busy || view.conflict} onClick={() => { void session.finish(confirmation); setConfirmation(null); }}>Confirm {confirmation === "submit" ? "submission" : "stop"}</button>
          <button className="button secondary" disabled={view.busy} onClick={() => setConfirmation(null)}>Keep working</button>
        </div>
      </section>}
    </footer>
  </article>;
}
