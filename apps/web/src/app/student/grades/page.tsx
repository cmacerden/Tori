import { z } from "zod";
import { requireActor } from "@/server/auth/actor";

const gradeSchema = z.object({
  activityId: z.uuid(), title: z.string(), className: z.string(), attemptId: z.uuid(),
  releasedAt: z.string(), earned: z.number().int().nonnegative(), possible: z.number().int().nonnegative(),
});

export default async function StudentGrades() {
  const { db } = await requireActor("student");
  const { data, error } = await db.rpc("student_grades");
  const parsed = z.object({ grades: z.array(gradeSchema) }).safeParse(data);
  if (error || !parsed.success) return <><h1>Grades</h1><p role="alert" className="message error">Grades could not be loaded. Refresh and try again.</p></>;
  const grades = parsed.data.grades;
  return <><h1>Released grades</h1><p>Only grades your teacher has released appear here. Retakes keep the highest released score.</p>
    {grades.length === 0 ? <section className="card"><p>No released grades yet.</p></section> : <ul className="grade-list">{grades.map(grade => <li key={grade.attemptId} className="card"><h2>{grade.title}</h2><p>{grade.className}</p><p>Score: {(grade.earned / 100).toFixed(2)} / {(grade.possible / 100).toFixed(2)}</p></li>)}</ul>}
  </>;
}
