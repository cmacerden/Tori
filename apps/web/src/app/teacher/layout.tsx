import { requireActor } from "@/server/auth/actor";
import { DashboardShell } from "@/components/dashboard-shell";
export default async function TeacherLayout({ children }: { children: React.ReactNode }) { const { actor } = await requireActor("teacher"); return <DashboardShell actor={actor}>{children}</DashboardShell>; }
export const dynamic = "force-dynamic";
