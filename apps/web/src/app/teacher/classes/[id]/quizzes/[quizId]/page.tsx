import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireActor } from "@/server/auth/actor";
import { QuizBuilder, QuizManagement } from "@/features/quizzes/builder";

export default async function EditQuiz({ params }: { params: Promise<{ id: string; quizId: string }> }) {
  const { actor, db } = await requireActor("teacher");
  const { id, quizId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(quizId).success) notFound();
  const { data: classroom, error: classError } = await db.from("classes").select("id").eq("id", id).eq("teacher_id", actor.id).maybeSingle();
  if (classError) throw new Error("Class lookup unavailable");
  if (!classroom) notFound();
  const { data: quiz, error } = await db.from("activities").select("id,title,state,revision,first_started_at,published_version_id").eq("id", quizId).eq("class_id", id).maybeSingle();
  if (error) throw new Error("Quiz lookup unavailable");
  if (!quiz) notFound();
  const { data: draft, error: draftError } = await db.rpc("read_quiz_draft", { target: quizId });
  const parsed = z.record(z.string(), z.string()).safeParse(draft);
  if (draftError || !parsed.success) throw new Error("Draft lookup unavailable");
  const locked = quiz.first_started_at !== null || quiz.state === "closed";
  return <><p><Link href={`/teacher/classes/${id}`}>Back to class</Link></p><h1>{quiz.title}</h1><p>Status: {quiz.state}. {quiz.published_version_id && "Students use the last published version; saving a draft does not change it."}</p><p><Link className="button secondary" href={`/teacher/classes/${id}/quizzes/${quizId}/grades`}>Review grades</Link></p>
    <QuizManagement classId={id} quizId={quizId} revision={quiz.revision} state={quiz.state} />
    {locked ? <p>This quiz is frozen or closed. Copy it to make a new quiz. Existing attempts continue after activity closure.</p> : <QuizBuilder key={quizId} classId={id} quizId={quizId} revision={quiz.revision} initial={parsed.data} />}
  </>;
}
