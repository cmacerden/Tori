"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { createClass, joinClass, rotateCode, type ClassActionState } from "@/server/classes/actions";
function CopyCode({ code }: { code: string }) {
  const [feedback, setFeedback] = useState("");
  async function copy() { try { await navigator.clipboard.writeText(code); setFeedback("Code copied."); } catch { setFeedback("Could not copy. Select the code to copy it."); } }
  return <><div className="invite-code-row"><code className="invite-code">{code}</code><button type="button" className="invite-copy" onClick={copy} aria-label="Copy enrollment code"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg></button></div><span role="status">{feedback}</span></>;
}
export function ClassForm({ mode, classId }: { mode: "create" | "join" | "rotate"; classId?: string }) {
  const action = mode === "create" ? createClass : mode === "join" ? joinClass : rotateCode;
  const [state, formAction, pending] = useActionState<ClassActionState, FormData>(action, {});
  return <div><form action={formAction}>
    {mode === "create" && <><label htmlFor="class-name">Class name</label><input id="class-name" name="name" placeholder="e.g. Mathematics · Section A" required maxLength={120} /></>}
    {mode === "join" && <><label htmlFor="class-code">Class code</label><input id="class-code" name="code" autoComplete="off" autoCapitalize="none" spellCheck={false} required minLength={22} maxLength={22} /><p className="muted">Your teacher provides this code. It enrolls you immediately.</p></>}
    {classId && <input type="hidden" name="classId" value={classId} />}
    <button className={"button" + (mode === "rotate" ? " secondary" : "")} disabled={pending}>{pending ? "Please wait…" : mode === "create" ? "Create class" : mode === "join" ? "Join a class" : "Generate a new code"}</button>
  </form>{state.error && <p role="alert" className="message error">{state.error}</p>}
  {state.code && <div className="message"><p><strong>Share this code with your students.</strong></p><CopyCode key={state.code} code={state.code} />{state.classId && mode === "create" && <p><Link href={"/teacher/classes/" + state.classId}>Open class →</Link></p>}</div>}</div>;
}