import Link from "next/link";
import { requireActor } from "@/server/auth/actor";
import { JoinClass } from "../join-class";
export default async function StudentClasses() {
 const { db } = await requireActor("student");
 const { data, error } = await db.from("classes").select("id,name,created_at").order("created_at", { ascending: false });
 return <div className="teacher-home teacher-classes-page"><header className="teacher-section-heading classes-page-header"><div><p className="teacher-kicker">YOUR CLASSROOM</p><h1>My classes</h1><p className="classes-intro">Find and open your classrooms here.</p></div><JoinClass /></header>{error ? <p role="alert" className="message error">Classes could not be loaded. Refresh to try again.</p> : data?.length ? <div className="teacher-class-grid">{data.map((item,index) => <Link href={'/student/classes/'+item.id} className="teacher-class-card" key={item.id}><div className={'teacher-class-accent teacher-accent-'+index%3}><h3>{item.name}</h3></div><p>Open classroom →</p></Link>)}</div> : <div className="teacher-empty"><h3>Your classroom starts here.</h3><p>Ask your teacher for a class code, then select Join a class.</p></div>}</div>;
}
