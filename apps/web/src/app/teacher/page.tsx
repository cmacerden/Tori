import Link from "next/link";
import Image from "next/image";
import { requireActor } from "@/server/auth/actor";
import { ClassCarousel } from "./class-carousel";
import { CreateClass } from "./create-class";
export default async function TeacherHome({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { actor, db } = await requireActor("teacher");
  const { data, error } = await db.from("classes").select("id,name,created_at").eq("teacher_id", actor.id).order("created_at", { ascending: false });
  const { notice } = await searchParams;
  return <div className="teacher-home"><header className="teacher-heading"><div><p className="teacher-kicker">YOUR CLASSROOM</p><h1>Welcome back, {actor.name}!</h1><p>A little organization for a great day of teaching.</p></div><CreateClass /></header>{notice && <p role="alert" className="message error">We couldn’t update that class. Check its details and try again.</p>}<section className="teacher-banner"><div><p className="teacher-kicker">YOUR CLASSROOM AT A GLANCE</p><h2>Ready for a great week?</h2><p>Open a class to manage your quizzes and review grades.</p><Link href="/teacher/classes" className="teacher-banner-link">View classes →</Link></div><Image src="/teacher-owl.svg" alt="" width={151} height={170} /></section><ClassCarousel classes={data ?? []} error={!!error} /></div>;
}
