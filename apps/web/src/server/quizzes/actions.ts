"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "../auth/actor";
import { draftFromForm, publicationFromForm } from "./authoring";

export type PreviewState = { error?: string; preview?: ReturnType<typeof publicationFromForm>["publicSnapshot"] };
export type EditorState = PreviewState & { id?: string; revision?: number; message?: string; editUrl?: string };
export async function updateQuiz(classId: string, _previous: EditorState, form: FormData): Promise<EditorState> {
  const { actor, db } = await requireActor("teacher");
  const target = z.uuid().safeParse(form.get("quizId"));
  const revision = z.coerce.number().int().min(0).max(2147483646).safeParse(form.get("revision"));
  if (!z.uuid().safeParse(classId).success || !target.success || !revision.success) return { error: "Quiz unavailable. Reload and try again." };
  const reply = (value: EditorState): EditorState => ({ id: target.data, revision: revision.data, ...value });
  const { data: owner, error: ownerError } = await db.from("classes").select("id").eq("id", classId).eq("teacher_id", actor.id).maybeSingle();
  if (ownerError || !owner) return reply({ error: "Class unavailable." });
  const intent = String(form.get("intent") ?? "preview");
  if (!["preview", "save", "publish"].includes(intent)) return reply({ error: "Choose a quiz action." });
  let draft; let snapshots;
  try {
    draft = draftFromForm(form);
    if (intent !== "save") snapshots = publicationFromForm(form);
  } catch {
    return reply({ error: "Check the title, settings, prompts, points and answers. Choice answers use the option number; matching pairs use left = right. You can save unfinished work as a draft." });
  }
  if (intent === "preview") return reply({ preview: snapshots!.publicSnapshot });
  const { data, error } = await db.rpc("write_quiz", {
    target_class: classId, target: target.data, expected_revision: revision.data, draft,
    pub: intent === "publish" ? snapshots!.publicSnapshot : null,
    secret: intent === "publish" ? snapshots!.privateSnapshot : null,
  });
  if (error) return reply({ error: error.code === "PT409" ? "Someone saved a newer revision. Reload the saved quiz before editing again." : error.code === "55000" ? "This quiz is frozen or closed. Copy it to make a new quiz." : "Could not save this quiz. Refresh and try again." });
  const result = z.object({ id: z.uuid(), revision: z.number().int().positive() }).safeParse(data);
  if (!result.success) return reply({ error: "Could not confirm the save. Reload the saved quiz before trying again." });
  revalidatePath(`/teacher/classes/${classId}`);
  revalidatePath(`/teacher/classes/${classId}/quizzes/${result.data.id}`);
  return { ...result.data, editUrl: `/teacher/classes/${classId}/quizzes/${result.data.id}`, message: intent === "publish" ? "Quiz published. Monitored starts will become available when the extension is ready." : "Draft saved. Publication is unchanged.", preview: snapshots?.publicSnapshot };
}

export async function manageQuiz(classId: string, quizId: string, _previous: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { actor, db } = await requireActor("teacher");
  if (!z.uuid().safeParse(classId).success || !z.uuid().safeParse(quizId).success) return { error: "Quiz unavailable." };
  const { data } = await db.from("activities").select("id,classes!inner(teacher_id)").eq("id", quizId).eq("class_id", classId).eq("classes.teacher_id", actor.id).maybeSingle();
  if (!data) return { error: "Quiz unavailable." };
  const intent = form.get("intent");
  if (intent === "copy") {
    const { data: copied, error } = await db.rpc("copy_quiz", { target: quizId });
    if (error || !z.uuid().safeParse(copied).success) return { error: "Could not copy the quiz. Try again." };
    revalidatePath(`/teacher/classes/${classId}`);
    redirect(`/teacher/classes/${classId}/quizzes/${copied}`);
  }
  if (intent !== "close") return { error: "Choose an action." };
  const revision = z.coerce.number().int().positive().safeParse(form.get("revision"));
  if (!revision.success) return { error: "Reload before closing." };
  const { error } = await db.rpc("close_quiz", { target: quizId, expected_revision: revision.data });
  if (error) return { error: "Could not close this revision. Reload and try again." };
  revalidatePath(`/teacher/classes/${classId}`);
  revalidatePath(`/teacher/classes/${classId}/quizzes/${quizId}`);
  return {};
}
