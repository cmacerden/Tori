import { requireActor } from "@/server/auth/actor";
import { ClassForm } from "@/features/classes/forms";
import { ClassList } from "@/features/classes/class-list";
export default async function TeacherHome({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { actor, db } = await requireActor("teacher");
  const { data, error } = await db.from("classes").select("id,name,created_at").eq("teacher_id", actor.id).order("created_at", { ascending: false });
  const { notice } = await searchParams;
  return <><section className="welcome-banner"><h1>Welcome back, {actor.name}.</h1><p>A little preparation. A focused classroom.</p></section>{notice && <p role="alert" className="message error">We couldn’t update that class. Check its details and try again.</p>}<div className="dashboard-columns"><section><h2>My classes{!error && <span className="count">{data?.length ?? 0}</span>}</h2>{error ? <p role="alert" className="message error">Classes could not be loaded. Refresh to try again.</p> : <ClassList classes={data ?? []} role="teacher" />}</section><aside className="card"><h2>Create a class</h2><ClassForm mode="create" /></aside></div></>;
}