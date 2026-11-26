"use client";
import { useRef } from "react";
import { ClassForm } from "@/features/classes/forms";
export function JoinClass() {
 const dialog = useRef<HTMLDialogElement>(null);
 return <><button className="teacher-primary create-trigger" onClick={() => dialog.current?.showModal()}>+ Join a class</button><dialog ref={dialog} className="create-dialog" aria-labelledby="join-class-title"><div className="create-dialog-heading"><h2 id="join-class-title">Join a class</h2><button type="button" aria-label="Close" onClick={() => dialog.current?.close()}>×</button></div><ClassForm mode="join" /></dialog></>;
}
