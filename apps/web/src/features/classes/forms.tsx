"use client";
import { useActionState } from "react";
import Link from "next/link";
import { createClass, joinClass, rotateCode, type ClassActionState } from "@/server/classes/actions";
export function ClassForm({ mode, classId }: { mode: "create" | "join" | "rotate"; classId?: string }) {
  const action = mode === "create" ? createClass : mode === "join" ? joinClass : rotateCode;
  const [state, formAction, pending] = useActionState<ClassActionState, FormData>(action, {});
  return <div><form action={formAction}>
    {mode === "create" && <><label htmlFor="class-name">Class name</label><input id="class-name" name="name" placeholder="e.g. Mathematics · Section A" required maxLength={120} /></>}
    {mode === "join" && <><label htmlFor="class-code">Class code</label><input id="class-code" name="code" autoComplete="off" autoCapitalize="none" spellCheck={false} required minLength={22} maxLength={22} /><p className="muted">Your teacher provides this code. It enrolls you immediately.</p></>}
    {classId && <input type="hidden" name="classId" value={classId} />}
    <button className={"button" + (mode === "rotate" ? " secondary" : "")} disabled={pending}>{pending ? "Please wait…" : mode === "create" ? "Create class" : mode === "join" ? "Join a class" : "Generate a new code"}</button>
  </form>{state.error && <p role="alert" className="message error">{state.error}</p>}
  {state.code && <div role="status" className="message"><p><strong>Share this code with your students.</strong> It’s shown here once. Generating a new code invalidates the old one.</p><code className="invite-code">{state.code}</code>{state.classId && mode === "create" && <p><Link href={"/teacher/classes/" + state.classId}>Open class →</Link></p>}</div>}</div>;
}