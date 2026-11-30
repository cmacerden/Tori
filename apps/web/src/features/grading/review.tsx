"use client";
import { useActionState } from "react";
import { reviewGrade, type GradeReviewState } from "@/server/grading/actions";

export type ReviewQuestion = {
  questionId: string; prompt: string; answer: string; status: "final" | "pending" | "excluded";
  earned: number | null; possible: number; revision: number;
};
export type ReviewAttempt = {
  attemptId: string; studentId: string; studentName: string; attemptNumber: number; state: string;
  released: boolean; prepared: boolean; questions: ReviewQuestion[];
  recoveredDrafts: { receivedAt: string; answers: { questionId: string; prompt: string; answer: string }[] }[];
};
const points = (value: number) => (value / 100).toFixed(2);
const finalized = (attempt: ReviewAttempt) => attempt.prepared && !attempt.questions.some(question => question.status === "pending");
const total = (attempt: ReviewAttempt) => attempt.questions.reduce((sum, question) => sum + (question.earned ?? 0), 0);
const receivedTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Time unavailable" : `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
};

export function GradeReview({ classId, quizId, attempts }: {
  classId: string; quizId: string; attempts: ReviewAttempt[];
}) {
  const [state, action, pending] = useActionState<GradeReviewState, FormData>(reviewGrade.bind(null, classId, quizId), {});
  const bulkRelease = attempts.some(attempt => finalized(attempt) && !attempt.released);
  const highest = new Map<string, ReviewAttempt>();
  for (const attempt of attempts.filter(finalized)) {
    if (!highest.has(attempt.studentId) || total(attempt) > total(highest.get(attempt.studentId)!)) highest.set(attempt.studentId, attempt);
  }
  return <div className="grade-review" aria-busy={pending}>
    {attempts.some(attempt => !attempt.prepared) && <form action={action} className="quiz-actions"><button className="button" name="intent" value="prepare" disabled={pending}>Prepare submitted grades</button><p>Grades automatically check objective answers; manual and held points stay pending.</p></form>}
    {bulkRelease && <form action={action} className="quiz-actions"><button className="button" name="intent" value="release_all" disabled={pending}>Release all finalized grades</button></form>}
    {pending && <p role="status">Saving…</p>}
    {state.error && <p role="alert" className="message error">{state.error} <a href="">Reload grades</a></p>}
    {state.message && <p role="status" className="message">{state.message}</p>}
    {highest.size > 0 && <section className="card"><h2>Highest finalized scores</h2><ul>{Array.from(highest.values()).map(attempt => <li key={attempt.studentId}>{attempt.studentName}: {points(total(attempt))} / {points(attempt.questions.reduce((sum, question) => sum + question.possible, 0))} · attempt {attempt.attemptNumber}</li>)}</ul></section>}
    {attempts.length === 0 ? <section className="card"><p>No submitted attempts yet.</p></section> : attempts.map(attempt => {
      const hasPending = attempt.questions.some(question => question.status === "pending");
      const context = `${attempt.studentName} attempt ${attempt.attemptNumber}`;
      return <section className="card section-block" key={attempt.attemptId} aria-label={context}>
        <h2>{attempt.studentName} · attempt {attempt.attemptNumber}</h2>
        <p>Completion: {attempt.state === "timed_out" ? "Automatically submitted at deadline" : "Submitted"}.</p>
        <p>{attempt.released ? "Released to the student." : "Not released."}</p>
        {attempt.recoveredDrafts.length > 0 && <div className="recovered-drafts">
          <h3>Recovered after submission</h3>
          <p>These answers arrived too late to replace the submitted copy. Use them only as context when reviewing points.</p>
          {attempt.recoveredDrafts.map((draft, index) => <details key={`${draft.receivedAt}-${index}`}>
            <summary>Recovered draft {index + 1} · {receivedTime(draft.receivedAt)}</summary>
            <dl>{draft.answers.map(answer => <div key={answer.questionId}>
              <dt>{answer.prompt}</dt><dd>{answer.answer}</dd>
            </div>)}</dl>
          </details>)}
        </div>}
        {!attempt.prepared ? <p>Prepare grades before reviewing this attempt.</p> : <ol className="grade-questions">
          {attempt.questions.map(question => <li key={question.questionId}>
            <p><strong>{question.prompt}</strong></p>
            <p className="grade-answer">Answer: {question.answer}</p>
            <p>Grade: {question.status === "excluded" ? "Ungraded — excluded from totals" : question.status === "pending" ? `pending / ${points(question.possible)}` : `${points(question.earned!)} / ${points(question.possible)}`}</p>
            {question.status !== "excluded" && <form action={action} className="inline-form" key={question.revision}>
              <input type="hidden" name="attemptId" value={attempt.attemptId} /><input type="hidden" name="questionId" value={question.questionId} />
              <input type="hidden" name="revision" value={question.revision} />
              <label>Points for {question.prompt}<input aria-label={`Points for ${question.prompt}, ${context}`} name="points" type="number" min="0" max={points(question.possible)} step="0.01" defaultValue={question.earned === null ? "" : points(question.earned)} required /></label>
              <button className="button secondary" name="intent" value={question.status === "pending" ? "confirm" : "adjust"} disabled={pending} aria-label={`${question.status === "pending" ? "Confirm" : "Save"} points for ${question.prompt}, ${context}`}>{question.status === "pending" ? "Confirm points" : "Save points"}</button>
            </form>}
          </li>)}
        </ol>}
        <form action={action} className="quiz-actions"><input type="hidden" name="attemptId" value={attempt.attemptId} />
          <button className="button" name="intent" value="release" disabled={pending || !finalized(attempt)} aria-label={`Release grade for ${context}`}>{attempt.released ? "Re-release grade" : "Release grade"}</button>
          {attempt.prepared && hasPending && <span className="muted">Confirm pending points before releasing.</span>}
        </form>
      </section>;
    })}
  </div>;
}
