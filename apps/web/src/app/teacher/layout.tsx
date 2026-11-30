import Link from "next/link";
import Image from "next/image";
import { requireActor } from "@/server/auth/actor";
import { logout } from "@/server/auth/actions";
import { TeacherNav } from "./teacher-nav";
import { ExtensionAccount } from "@/features/attempts/extension-account";
import "./teacher-dashboard.css";
export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const { actor } = await requireActor("teacher");
  const initials = actor.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  return <div className="teacher-shell"><ExtensionAccount /><a className="skip-link" href="#content">Skip to content</a><aside className="teacher-sidebar"><Link href="/teacher" className="teacher-logo"><Image src="/teacher-owl-face.svg" alt="" width={46} height={41} /> <strong>tori</strong></Link><p className="teacher-nav-label">YOUR CLASSROOM</p><TeacherNav /><div className="teacher-profile"><span aria-hidden="true">{initials}</span><div><strong>{actor.name}</strong><small>Teacher</small></div></div><form action={logout} data-tori-logout><button className="teacher-logout">Log out</button></form></aside><main className="teacher-main" id="content">{children}</main></div>;
}
export const dynamic = "force-dynamic";
