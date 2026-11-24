"use client";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { updateQuiz, manageQuiz, type EditorState } from "@/server/quizzes/actions";
import { QuizPreview } from "./preview";

const types = [["choice", "Multiple choice"], ["boolean", "True / false"], ["short", "Short text"], ["long", "Long text"], ["blanks", "Fill in the blanks"], ["matching", "Matching"]];
type Fields = Record<string, string>;
function QuestionFields({ index, initial }: { index: number; initial: Fields }) {
  const prefix = `q${index}.`;
  const field = (name: string, fallback = "") => initial[prefix + name] ?? fallback;
  const [type, setType] = useState(field("type", "choice"));
  const [points, setPoints] = useState(field("points", ["short", "long"].includes(type) ? "" : "1"));
  const [pointsEdited, setPointsEdited] = useState(Object.hasOwn(initial, prefix + "points"));
  const input = (name: string, label: string, inputType = "text") => <label>{label}<input name={prefix + name} type={inputType} defaultValue={field(name)} required /></label>;
  return <fieldset className="card section-block"><legend>Question {index + 1}</legend>
    <label>Question type<select name={prefix + "type"} value={type} onChange={event => {
      setType(event.target.value);
      if (!pointsEdited) setPoints(["short", "long"].includes(event.target.value) ? "" : "1");
    }}>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Section heading<input name={prefix + "section"} defaultValue={field("section", "Questions")} maxLength={200} /></label>
    <label>Prompt<textarea name={prefix + "prompt"} defaultValue={field("prompt")} required maxLength={10000} /></label>
    <label>Points<input name={prefix + "points"} type="number" min="0" step="0.01" required={["short", "long"].includes(type)} value={points} onChange={event => { setPoints(event.target.value); setPointsEdited(true); }} /></label>
    <label><input type="checkbox" name={prefix + "held"} defaultChecked={field("held") === "on"} /> Hold points for review</label>
    <label><input type="checkbox" name={prefix + "ungraded"} defaultChecked={field("ungraded") === "on"} /> Ungraded</label>
    {type === "choice" && <><label>Options (one per line)<textarea name={prefix + "options"} defaultValue={field("options")} required /></label>{input("correct", "Correct option number", "number")}</>}
    {type === "boolean" && <label>Correct answer<select name={prefix + "correct"} defaultValue={field("correct", "true")}><option value="true">True</option><option value="false">False</option></select></label>}
    {type === "short" && <><label>Accepted answers (one per line)<textarea name={prefix + "answers"} defaultValue={field("answers")} /></label><label><input type="checkbox" name={prefix + "manual"} defaultChecked={field("manual") === "on"} /> Grade manually</label></>}
    {type === "long" && <p>This answer will be reviewed manually.</p>}
    {type === "blanks" && <label>Answers (one blank per line; separate alternatives with |)<textarea name={prefix + "answers"} defaultValue={field("answers")} required /></label>}
    {type === "matching" && <label>Correct pairs (one left = right pair per line)<textarea name={prefix + "pairs"} defaultValue={field("pairs")} required /></label>}
  </fieldset>;
}

export function QuizBuilder({ classId, quizId, revision = 0, initial = {} }: { classId: string; quizId: string; revision?: number; initial?: Fields }) {
  const [count, setCount] = useState(Number(initial.count ?? 1));
  const [state, action, pending] = useActionState<EditorState, FormData>(updateQuiz.bind(null, classId), {});
  const [validationError, setValidationError] = useState(false);
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error || state.message || state.preview) {
      feedback.current?.focus();
      feedback.current?.scrollIntoView({ block: "start" });
    }
  }, [state]);
  return <><p>Save unfinished work as a draft. Publishing validates every question. Grades are released manually.</p>
    <form className="quiz-builder" action={action} onReset={event => event.preventDefault()} onInvalid={() => setValidationError(true)} onSubmit={() => setValidationError(false)}>
      <input type="hidden" name="quizId" value={state.id ?? quizId} /><input type="hidden" name="revision" value={state.revision ?? revision} />
      <fieldset disabled={pending} className="quiz-fields"><section className="card"><label>Quiz title<input name="title" defaultValue={initial.title} required maxLength={200} /></label>
        <label>Theme color<input name="theme" type="color" defaultValue={initial.theme ?? "#3b5ccc"} /></label>
        <label>Target item count<input name="target" type="number" min="1" max="500" defaultValue={initial.target ?? "1"} required /></label>
        <p>Actual item count: {count}</p>
        <label>Time limit in minutes (leave blank for untimed)<input name="duration" type="number" min="1" max="1440" defaultValue={initial.duration} /></label>
        <label>Allowed attempts<input name="attempts" type="number" min="1" max="100" defaultValue={initial.attempts ?? "1"} required /></label>
      </section><input type="hidden" name="count" value={count} />
      {Array.from({ length: count }, (_, index) => <QuestionFields key={index} index={index} initial={initial} />)}
      <div className="quiz-actions"><button className="button secondary" type="button" disabled={count >= 500} onClick={() => setCount(count + 1)}>Add question</button>{count > 1 && <button className="button secondary" type="button" onClick={() => setCount(count - 1)}>Remove last question</button>}
        <button className="button secondary" name="intent" value="preview">Check quiz preview</button><button className="button secondary" name="intent" value="save" formNoValidate>Save draft</button><button className="button" name="intent" value="publish">Publish quiz</button>
      </div>{pending && <p role="status">Working…</p>}{validationError && <p role="alert">Complete the required fields before previewing or publishing. Save draft keeps unfinished work.</p>}
      </fieldset>
    </form><div ref={feedback} tabIndex={-1} className="quiz-feedback">{state.error && <p role="alert">{state.error}</p>}{state.message && <p role="status">{state.message} {state.editUrl && <Link href={state.editUrl}>Open saved quiz</Link>}</p>}{state.preview && <QuizPreview key={JSON.stringify(state.preview)} snapshot={state.preview} />}</div>
  </>;
}

export function QuizManagement({ classId, quizId, revision, state }: { classId: string; quizId: string; revision: number; state: string }) {
  const [result, action, pending] = useActionState(manageQuiz.bind(null, classId, quizId), {});
  return <form action={action} className="quiz-actions"><input type="hidden" name="revision" value={revision} /><button className="button secondary" name="intent" value="copy" disabled={pending}>Copy as new quiz</button>{state === "published" && <button className="button secondary" name="intent" value="close" disabled={pending}>Close to new attempts</button>}{result.error && <p role="alert">{result.error}</p>}</form>;
}
