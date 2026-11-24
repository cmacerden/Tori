"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireActor } from "../auth/actor";
import { adjustGrade, confirmHeldPoints, releaseGrade, releaseGrades } from "./release";
import { gradeActivityAttempts } from "./service";

export type GradeReviewState = { error?: string; message?: string };

function exactPoints(value: FormDataEntryValue | null) {
  const raw = String(value ?? "").trim();
  if (raw.length > 19 || !/^\d+(?:\.\d{1,2})?$/.test(raw)) throw new Error("Use points with at most two decimal places.");
  const [whole, fraction = ""] = raw.split(".");
  const exact = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (exact > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Points exceed the supported range.");
  return Number(exact);
}

export async function reviewGrade(classId: string, quizId: string, _previous: GradeReviewState, form: FormData): Promise<GradeReviewState> {
  const { actor, db } = await requireActor("teacher");
  if (!z.uuid().safeParse(classId).success || !z.uuid().safeParse(quizId).success) return { error: "Quiz unavailable." };
  const { data: quiz } = await db.from("activities").select("id,classes!inner(teacher_id)").eq("id", quizId).eq("class_id", classId).eq("classes.teacher_id", actor.id).maybeSingle();
  if (!quiz) return { error: "Quiz unavailable." };
  const intent = String(form.get("intent") ?? "");
  const attempt = z.uuid().safeParse(form.get("attemptId"));
  const question = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).safeParse(form.get("questionId"));
  try {
    if (!["prepare", "release_all"].includes(intent)) {
      if (!attempt.success) return { error: "Attempt unavailable." };
      const { data: row, error } = await db.from("attempts").select("id").eq("id", attempt.data).eq("activity_id", quizId).eq("class_id", classId).maybeSingle();
      if (error || !row) return { error: "Attempt unavailable." };
    }
    if (intent === "prepare") {
      await gradeActivityAttempts(db, quizId);
    } else if (intent === "release_all") {
      await releaseGrades(db, { activityId: quizId });
    } else if (intent === "release") {
      if (!attempt.success) return { error: "Attempt unavailable." };
      await releaseGrade(db, { attemptId: attempt.data });
    } else if (intent === "confirm" || intent === "adjust") {
      if (!attempt.success || !question.success) return { error: "Grade unavailable." };
      const earned = exactPoints(form.get("points"));
      const revisionText = String(form.get("revision") ?? "");
      if (!/^\d{1,10}$/.test(revisionText)) return { error: "Reload the grade before reviewing it." };
      const revision = Number(revisionText);
      if (intent === "confirm") await confirmHeldPoints(db, { attemptId: attempt.data, questionId: question.data, earned, revision });
      else await adjustGrade(db, { attemptId: attempt.data, questionId: question.data, earned, revision });
    } else {
      return { error: "Choose an action." };
    }
  } catch (error) {
    return { error: error instanceof Error && error.message.includes("another tab") ? error.message : "Could not update this grade. Check points and reload before trying again." };
  }
  revalidatePath(`/teacher/classes/${classId}/quizzes/${quizId}/grades`);
  revalidatePath(`/teacher/classes/${classId}/quizzes/${quizId}`);
  revalidatePath("/student/grades");
  return { message: intent === "prepare" ? "Submitted grades prepared. Existing reviews were preserved." : intent === "release_all" ? "Finalized grades released. Pending grades were skipped." : intent === "release" ? "Grade released." : "Grade saved. Release it again to update the student view." };
}
