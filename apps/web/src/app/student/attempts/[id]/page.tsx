import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireActor } from "@/server/auth/actor";
import { studentPlayerEnabled } from "@/server/attempts/player-gate";
import { readPlayerAttempt } from "@/server/attempts/read";

export default async function StudentAttempt({ params }: { params: Promise<{ id: string }> }) {
  if (!studentPlayerEnabled) notFound();
  const { db } = await requireActor("student");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const attempt = await readPlayerAttempt(db, id);
  redirect(`/student/classes/${attempt.classId}/activities/${attempt.activityId}${
    attempt.state === "in_progress" ? "" : `?attemptId=${attempt.attemptId}`
  }`);
}
