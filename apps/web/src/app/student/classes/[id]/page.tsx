import { notFound } from "next/navigation";
import { z } from "zod";
import { requireActor } from "@/server/auth/actor";
export default async function StudentClass({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireActor("student");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: classroom, error: classError } = await db.from("classes").select("id,name").eq("id", id).maybeSingle();
  if (classError) throw new Error("Class lookup unavailable");
  if (!classroom) notFound();
  return <><h1>{classroom.name}</h1><section className="card"><h2>No exams yet.</h2><p>Published quizzes and Google Forms sessions will appear here when exam features are connected.</p></section></>;
}