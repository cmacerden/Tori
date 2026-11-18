import { notFound } from "next/navigation";
import { z } from "zod";
import { requireActor } from "@/server/auth/actor";
import { ClassForm } from "@/features/classes/forms";
import { editClass, removeStudent } from "@/server/classes/actions";
export default async function TeacherClass({ params }: { params: Promise<{ id: string }> }) {
  const { actor, db } = await requireActor("teacher");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: classroom, error: classError } = await db.from("classes").select("id,name").eq("id", id).eq("teacher_id", actor.id).maybeSingle();
  if (classError) throw new Error("Class lookup unavailable");
  if (!classroom) notFound();
  const { data: roster, error } = await db.rpc("class_roster", { target: id });
  return <><h1>{classroom.name}</h1><div className="dashboard-columns"><section className="card"><h2>Students{!error && <span className="count">{roster?.length ?? 0}</span>}</h2>{error ? <p role="alert">Could not load the roster. Refresh to try again.</p> : !roster?.length ? <p>No students yet. Share a class code to invite them.</p> : <ul className="roster">{roster.map((student: { id: string; display_name: string }) => <li key={student.id}><span>{student.display_name}</span><form action={removeStudent}><input type="hidden" name="classId" value={id} /><input type="hidden" name="studentId" value={student.id} /><button className="button secondary" aria-label={"Remove " + student.display_name}>Remove</button></form></li>)}</ul>}<h2>Exams</h2><p>Exam authoring is planned for the next stage.</p></section><aside><section className="card"><h2>Class details</h2><form action={editClass}><input type="hidden" name="classId" value={id} /><label htmlFor="name">Class name</label><input id="name" name="name" defaultValue={classroom.name} required maxLength={120} /><button className="button">Save changes</button></form></section><section className="card" style={{ marginTop: 20 }}><h2>Enrollment code</h2><p className="muted">Existing members stay enrolled when you change the code.</p><ClassForm mode="rotate" classId={id} /></section></aside></div></>;
}