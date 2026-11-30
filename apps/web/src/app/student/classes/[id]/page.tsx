import { notFound } from "next/navigation";
import { z } from "zod";
import { requireActor } from "@/server/auth/actor";
import Link from "next/link";
import { studentPlayerEnabled } from "@/server/attempts/player-gate";
import { readStudentActivities } from "@/server/attempts/read";
export default async function StudentClass({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireActor("student");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: classroom, error: classError } = await db.from("classes").select("id,name").eq("id", id).maybeSingle();
  if (classError) throw new Error("Class lookup unavailable");
  if (!classroom) notFound();
  if (!studentPlayerEnabled) return <><h1>{classroom.name}</h1><section className="card"><h2>Exam entry is not available yet.</h2><p>Student exam entry remains closed while monitoring readiness checks are completed.</p></section></>;
  const activities = await readStudentActivities(db, id);
  return <><h1>{classroom.name}</h1><section className="class-grid" aria-label="Class exams">
    {activities.map(activity => <article className="card" key={activity.activityId}>
      <h2>{activity.title}</h2><p>{activity.actualItemCount} questions · {activity.durationMinutes === null ? "Untimed" : `${activity.durationMinutes} minutes`} · {activity.attemptsUsed}/{activity.attemptLimit} attempts used</p>
      <Link className="button" href={`/student/classes/${id}/activities/${activity.activityId}`}>Exam details</Link>
    </article>)}
    {activities.length === 0 && <p>No published quizzes are available.</p>}
  </section></>;
}
