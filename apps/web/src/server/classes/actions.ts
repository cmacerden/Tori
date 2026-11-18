"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { classInputSchema, joinClassSchema } from "@tori/contracts";
import { z } from "zod";
import { requireActor } from "../auth/actor";

export type ClassActionState = { error?: string; code?: string; classId?: string };

export async function createClass(_previous: ClassActionState, form: FormData): Promise<ClassActionState> {
  const { db } = await requireActor("teacher");
  const parsed = classInputSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter a class name (1–120 characters)." };
  const { data, error } = await db.rpc("create_class", { class_name: parsed.data.name });
  const created = z.object({ class_id: z.uuid(), invite_code: z.string().regex(/^[A-Za-z0-9_-]{22}$/) }).safeParse(data?.[0]);
  if (error || !created.success) return { error: "Could not create the class. Try again." };
  revalidatePath("/teacher");
  return { code: created.data.invite_code, classId: created.data.class_id };
}
export async function rotateCode(_previous: ClassActionState, form: FormData): Promise<ClassActionState> {
  const { db } = await requireActor("teacher");
  const target = z.uuid().safeParse(form.get("classId"));
  if (!target.success) return { error: "Class unavailable." };
  const { data, error } = await db.rpc("rotate_class_code", { target: target.data });
  if (error || typeof data !== "string") return { error: "Could not rotate the code." };
  return { code: data, classId: target.data };
}
export async function joinClass(_previous: ClassActionState, form: FormData): Promise<ClassActionState> {
  const { db } = await requireActor("student");
  const parsed = joinClassSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the code your teacher gave you." };
  const { data, error } = await db.rpc("join_class", { invite_code: parsed.data.code });
  if (error || typeof data !== "string") return { error: "Code unavailable or too many tries. Check with your teacher, or wait a minute." };
  redirect("/student/classes/" + data);
}
export async function editClass(form: FormData) {
  const { db } = await requireActor("teacher");
  const target = z.uuid().safeParse(form.get("classId"));
  const parsed = classInputSchema.safeParse(Object.fromEntries(form));
  if (!target.success || !parsed.success) redirect("/teacher?notice=invalid");
  const { error } = await db.rpc("edit_class", { target: target.data, class_name: parsed.data.name });
  if (error) redirect("/teacher?notice=failed");
  revalidatePath("/teacher");
  redirect("/teacher/classes/" + target.data);
}
export async function removeStudent(form: FormData) {
  const { db } = await requireActor("teacher");
  const target = z.uuid().safeParse(form.get("classId"));
  const student = z.uuid().safeParse(form.get("studentId"));
  if (!target.success || !student.success) redirect("/teacher?notice=invalid");
  const { error } = await db.rpc("remove_class_student", { target: target.data, student: student.data });
  if (error) redirect("/teacher?notice=failed");
  revalidatePath("/teacher/classes/" + target.data);
  redirect("/teacher/classes/" + target.data);
}