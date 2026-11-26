"use client";
import { useRef } from "react";
import { ClassForm } from "@/features/classes/forms";
export function CreateClass() {
 const dialog = useRef<HTMLDialogElement>(null);
 return <><button className="teacher-primary create-trigger" onClick={() => dialog.current?.showModal()}>+ Create a class</button><dialog ref={dialog} className="create-dialog" aria-labelledby="create-class-title"><div className="create-dialog-heading"><h2 id="create-class-title">Create a class</h2><button type="button" aria-label="Close" onClick={() => dialog.current?.close()}>×</button></div><ClassForm mode="create" /></dialog></>;
}
