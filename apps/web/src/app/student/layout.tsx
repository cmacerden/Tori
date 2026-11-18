import { requireActor } from "@/server/auth/actor";
import { DashboardShell } from "@/components/dashboard-shell";
export default async function StudentLayout({ children }: { children: React.ReactNode }) { const { actor } = await requireActor("student"); return <DashboardShell actor={actor}>{children}</DashboardShell>; }
export const dynamic = "force-dynamic";
