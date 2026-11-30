import { notFound } from "next/navigation";
import { z } from "zod";
import { requireActor } from "@/server/auth/actor";
import { studentPlayerEnabled } from "@/server/attempts/player-gate";
import { readPlayerAttempt, readStudentActivities } from "@/server/attempts/read";
import { StudentExam } from "@/features/attempts/student-exam";

export default async function StudentActivity({ params, searchParams }: {
  params: Promise<{ id: string; activityId: string }>;
  searchParams: Promise<{ attemptId?: string }>;
}) {
  if (!studentPlayerEnabled) notFound();
  const { actor, db } = await requireActor("student");
  const { id, activityId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(activityId).success) notFound();
  const activity = (await readStudentActivities(db, id)).find(item => item.activityId === activityId);
  if (!activity) notFound();
  const { attemptId } = await searchParams;
  if (attemptId && !z.uuid().safeParse(attemptId).success) notFound();
  const initial = attemptId ? await readPlayerAttempt(db, attemptId) : undefined;
  if (initial && (initial.classId !== id || initial.activityId !== activityId || initial.state === "in_progress")) notFound();
  return <StudentExam studentId={actor.id} activity={activity} initial={initial} />;
}
