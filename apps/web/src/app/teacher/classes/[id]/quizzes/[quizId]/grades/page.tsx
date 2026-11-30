import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import type { PublicQuestion } from "@tori/contracts";
import { requireActor } from "@/server/auth/actor";
import { readGradingReview } from "@/server/grading/service";
import { GradeReview, type ReviewAttempt } from "@/features/grading/review";
import "./grades.css";

function answerText(question: PublicQuestion, value: unknown) {
  if (value === undefined || value === null || value === "") return "No answer";
  if (typeof value === "boolean") return value ? "True" : "False";
  if (typeof value === "string") {
    return question.type === "choice" ? question.options.find(option => option.id === value)?.label ?? value : value;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (question.type === "matching") {
      return entries.map(([left, right]) => `${question.left.find(item => item.id === left)?.label ?? left} → ${question.right.find(item => item.id === right)?.label ?? right}`).join("; ") || "No answer";
    }
    if (question.type === "blanks") return question.blanks.map(id => `${id}: ${String((value as Record<string, unknown>)[id] ?? "No answer")}`).join("; ");
  }
  return String(value);
}

export default async function QuizGrades({ params }: { params: Promise<{ id: string; quizId: string }> }) {
  const { actor, db } = await requireActor("teacher");
  const { id, quizId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(quizId).success) notFound();
  const { data: classroom, error: classError } = await db.from("classes").select("id").eq("id", id).eq("teacher_id", actor.id).maybeSingle();
  if (classError) throw new Error("Class lookup unavailable");
  if (!classroom) notFound();
  const { data: quiz, error: quizError } = await db.from("activities").select("id,title").eq("id", quizId).eq("class_id", id).maybeSingle();
  if (quizError) throw new Error("Quiz lookup unavailable");
  if (!quiz) notFound();

  let attempts: ReviewAttempt[] = [];
  let failed = false;
  try {
    const [{ data: roster, error }, reviews] = await Promise.all([
      db.rpc("class_roster", { target: id }), readGradingReview(db, quizId),
    ]);
    if (error) throw new Error("Roster unavailable");
    const names = new Map(z.array(z.object({ id: z.uuid(), display_name: z.string() })).parse(roster).map(student => [student.id, student.display_name]));
    attempts = reviews.map(review => {
      const grades = new Map(review.grades.map(grade => [grade.questionId, grade]));
      const items = review.publicSnapshot.sections.flatMap(section => section.items);
      return {
        attemptId: review.attemptId, studentId: review.studentId,
        studentName: names.get(review.studentId) ?? "Former class member",
        attemptNumber: review.attemptNumber, state: review.state, released: review.released,
        prepared: items.length > 0 && items.every(item => grades.has(item.question.id)),
        recoveredDrafts: review.recoveredDrafts.map(draft => ({
          receivedAt: draft.receivedAt,
          answers: items.map(item => ({
            questionId: item.question.id,
            prompt: item.question.prompt,
            answer: answerText(item.question, draft.answers[item.question.id]),
          })),
        })),
        questions: items.map(item => {
          const grade = grades.get(item.question.id);
          return {
            questionId: item.question.id, prompt: item.question.prompt,
            answer: answerText(item.question, review.answers[item.question.id]),
            status: grade?.status ?? "pending", earned: grade?.earned ?? null,
            possible: grade?.possible ?? item.points, revision: grade?.revision ?? 0,
          };
        }),
      };
    });
  } catch {
    failed = true;
  }
  return <><p><Link href={`/teacher/classes/${id}/quizzes/${quizId}`}>Back to quiz</Link></p>
    <h1>Review grades: {quiz.title}</h1>
    <p>Submitted and timed-out attempts only. Pending points are never zero. Editing a released grade hides it until you release it again.</p>
    {failed ? <p role="alert" className="message error">Grades could not be loaded. Refresh and try again.</p> : <GradeReview classId={id} quizId={quizId} attempts={attempts} />}
  </>;
}
