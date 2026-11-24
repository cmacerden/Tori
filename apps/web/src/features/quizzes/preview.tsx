import type { PublicQuestion } from "@tori/contracts";
import type { buildPublicationSnapshots } from "@/server/quizzes/publication";
// Type-only server import: answer keys are never part of these props.
export type PublicQuiz = ReturnType<typeof buildPublicationSnapshots>["publicSnapshot"];

function AnswerFields({ question }: { question: PublicQuestion }) {
  const name = "preview-" + question.id;
  switch (question.type) {
    case "choice": return <div className="preview-options">{question.options.map(option => <label key={option.id}><input type="radio" name={name} value={option.id} />{option.label}</label>)}</div>;
    case "boolean": return <div className="preview-options">{["True", "False"].map(label => <label key={label}><input type="radio" name={name} value={label.toLowerCase()} />{label}</label>)}</div>;
    case "short": return <label>Your answer<input name={name} maxLength={100000} /></label>;
    case "long": return <label>Your answer<textarea name={name} maxLength={100000} /></label>;
    case "blanks": return <>{question.blanks.map((id, index) => <label key={id}>Blank {index + 1}<input name={name + "-" + id} /></label>)}</>;
    case "matching": return <>{question.left.map(item => <label key={item.id}>{item.label}<select name={name + "-" + item.id} defaultValue=""><option value="">Choose a match</option>{question.right.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>)}</>;
  }
}

export function QuizPreview({ snapshot }: { snapshot: PublicQuiz }) {
  return <section className="card section-block" aria-label="Quiz preview" style={{ borderTop: `4px solid ${snapshot.theme}` }}>
    <h2>{snapshot.title}</h2><p role="status">Preview ready. Try the answer controls below. Preview answers are not saved or graded.</p>
    <p className="muted">Last checked preview. Check again after editing.</p>
    <p>{snapshot.actualItemCount} questions · {snapshot.durationMinutes === null ? "Untimed" : `${snapshot.durationMinutes} minutes`} · {snapshot.attemptLimit} allowed attempts</p>
    {snapshot.sections.map(section => <section key={section.id}><h3>{section.heading}</h3>{section.items.map((item, index) => <fieldset key={item.question.id} className="preview-question"><legend>{index + 1}. {item.question.prompt} ({item.points / 100} points)</legend><AnswerFields question={item.question} /></fieldset>)}</section>)}
  </section>;
}
