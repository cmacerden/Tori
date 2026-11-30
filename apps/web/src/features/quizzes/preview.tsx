import { AnswerFields } from "../attempts/answer-fields";
import type { buildPublicationSnapshots } from "@/server/quizzes/publication";
// Type-only server import: answer keys are never part of these props.
export type PublicQuiz = ReturnType<typeof buildPublicationSnapshots>["publicSnapshot"];

export function QuizPreview({ snapshot }: { snapshot: PublicQuiz }) {
  return <section className="card section-block" aria-label="Quiz preview" style={{ borderTop: `4px solid ${snapshot.theme}` }}>
    <h2>{snapshot.title}</h2><p role="status">Preview ready. Try the answer controls below. Preview answers are not saved or graded.</p>
    <p className="muted">Last checked preview. Check again after editing.</p>
    <p>{snapshot.actualItemCount} questions · {snapshot.durationMinutes === null ? "Untimed" : `${snapshot.durationMinutes} minutes`} · {snapshot.attemptLimit} allowed attempts</p>
    {snapshot.sections.map(section => <section key={section.id}><h3>{section.heading}</h3>{section.items.map((item, index) => <fieldset key={item.question.id} className="preview-question"><legend>{index + 1}. {item.question.prompt} ({item.points / 100} points)</legend><AnswerFields question={item.question} prefix="preview" /></fieldset>)}</section>)}
  </section>;
}
