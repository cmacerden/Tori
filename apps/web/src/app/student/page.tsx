import Link from "next/link";
import { requireActor } from "@/server/auth/actor";
import { ClassForm } from "@/features/classes/forms";
import { ClassList } from "@/features/classes/class-list";
export default async function StudentHome() {
  const { actor, db } = await requireActor("student");
  const { data, error } = await db.from("classes").select("id,name,created_at").order("created_at", { ascending: false });
  return <><section className="welcome-banner"><h1>Hello, {actor.name}.</h1><p>Your classes, your next steps.</p></section><div className="dashboard-columns"><div><section className="card"><span className="pill">COMING UP</span><h2>No exams yet.</h2><p>Your published exams will appear here when exam features are connected.</p><p><Link href="/student/grades">View released grades</Link></p></section><section className="section-block"><h2>My classes{!error && <span className="count">{data?.length ?? 0}</span>}</h2>{error ? <p role="alert" className="message error">Classes could not be loaded. Refresh to try again.</p> : <ClassList classes={data ?? []} role="student" />}</section></div><aside className="card"><h2>Join your classroom</h2><ClassForm mode="join" /></aside></div></>;
}