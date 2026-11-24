import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireActor } from "@/server/auth/actor";
import { QuizBuilder } from "@/features/quizzes/builder";

export default async function NewQuiz({ params }: { params: Promise<{ id: string }> }) {
  const { actor, db } = await requireActor("teacher");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data, error } = await db.from("classes").select("id,name").eq("id", id).eq("teacher_id", actor.id).maybeSingle();
  if (error) throw new Error("Class lookup unavailable");
  if (!data) notFound();
  return <><h1>Create a quiz</h1><p>{data.name}</p><QuizBuilder classId={id} quizId={randomUUID()} /></>;
}
