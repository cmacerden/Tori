import Link from "next/link";
import { requireActor } from "@/server/auth/actor";
import { CreateClass } from "../create-class";
export default async function TeacherClasses() {
 const { actor, db } = await requireActor("teacher");
 const { data, error } = await db.from("classes").select("id,name,created_at").eq("teacher_id", actor.id).order("created_at", { ascending: false });
 return <div className="teacher-home teacher-classes-page"><header className="teacher-section-heading classes-page-header"><div><p className="teacher-kicker">YOUR CLASSROOM</p><h1>My classes</h1><p className="classes-intro">Manage your classes and open a classroom to get started.</p></div><CreateClass /></header>{error ? <p role="alert" className="message error">Classes could not be loaded. Refresh to try again.</p> : data?.length ? <div className="teacher-class-grid">{data.map((item, index) => <Link href={'/teacher/classes/' + item.id} className="teacher-class-card" key={item.id}><div className={'teacher-class-accent teacher-accent-' + index % 3}><h3>{item.name}</h3></div><p>Open classroom →</p></Link>)}</div> : <div className="teacher-empty"><h3>Your first class starts here.</h3><p>Create a class, then share its code with your students.</p></div>}</div>;
}
