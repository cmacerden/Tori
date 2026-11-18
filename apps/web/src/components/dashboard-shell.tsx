import Link from "next/link";
import Image from "next/image";
import type { Actor } from "@/server/auth/policy";
import { logout } from "@/server/auth/actions";
export function DashboardShell({ actor, children }: { actor: Actor; children: React.ReactNode }) {
  return <><a className="skip-link" href="#content">Skip to content</a><header className="public-header wrap"><Link href={"/" + actor.role} className="brand"><Image src="/tori-face.svg" alt="Tori owl" width={40} height={29} style={{ width: 40, height: "auto" }} />Tori</Link><nav aria-label="Classroom"><Link href={"/" + actor.role}>My classes</Link><form action={logout}><button className="button secondary" style={{ marginTop: 0 }}>Log out</button></form></nav></header><main className="wrap dashboard" id="content"><p className="eyebrow">{actor.role === "teacher" ? "TEACHER" : "STUDENT"} CLASSROOM</p>{children}</main></>;
}