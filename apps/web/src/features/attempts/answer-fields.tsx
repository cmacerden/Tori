import type { Answer, PublicQuestion } from "@tori/contracts";

export function AnswerFields({ question, value = null, onChange, prefix = "answer" }: {
  question: PublicQuestion; value?: Answer; onChange?: (value: Answer) => void; prefix?: string;
}) {
  const name = `${prefix}-${question.id}`;
  const map = value && typeof value === "object" ? value : {};
  const updateMap = (id: string, text: string) => {
    const next = { ...map };
    if (text) next[id] = text;
    else delete next[id];
    onChange?.(next);
  };
  switch (question.type) {
    case "choice": return <div className="preview-options">{question.options.map(option =>
      <label key={option.id}><input type="radio" name={name} value={option.id}
        checked={onChange ? value === option.id : undefined}
        onChange={onChange ? () => onChange(option.id) : undefined} />{option.label}</label>)}</div>;
    case "boolean": return <div className="preview-options">{[true, false].map(option =>
      <label key={String(option)}><input type="radio" name={name} value={String(option)}
        checked={onChange ? value === option : undefined}
        onChange={onChange ? () => onChange(option) : undefined} />{option ? "True" : "False"}</label>)}</div>;
    case "short": return <label>Your answer<input name={name} maxLength={100000}
      value={onChange ? typeof value === "string" ? value : "" : undefined}
      onChange={onChange ? event => onChange(event.target.value) : undefined} /></label>;
    case "long": return <label>Your answer<textarea name={name} maxLength={100000} rows={6}
      value={onChange ? typeof value === "string" ? value : "" : undefined}
      onChange={onChange ? event => onChange(event.target.value) : undefined} /></label>;
    case "blanks": return <>{question.blanks.map((id, index) =>
      <label key={id}>Blank {index + 1}<input name={`${name}-${id}`} maxLength={100000}
        value={onChange ? map[id] ?? "" : undefined}
        onChange={onChange ? event => updateMap(id, event.target.value) : undefined} /></label>)}</>;
    case "matching": return <>{question.left.map(item =>
      <label key={item.id}>{item.label}<select name={`${name}-${item.id}`}
        value={onChange ? map[item.id] ?? "" : undefined} defaultValue={onChange ? undefined : ""}
        onChange={onChange ? event => updateMap(item.id, event.target.value) : undefined}>
        <option value="">Choose a match</option>{question.right.map(option =>
          <option key={option.id} value={option.id}>{option.label}</option>)}
      </select></label>)}</>;
  }
}
